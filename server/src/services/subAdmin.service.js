// Owner: Sunera (Sub Admin). The database work behind /api/sub-admin.
import { FieldValue, Timestamp } from "firebase-admin/firestore";

const REQUEST_STATUSES = [
  "pending",
  "inspection_scheduled",
  "inspection_completed",
  "cancelled",
];


const INSPECTION_STATUSES = ["scheduled", "in_progress", "completed", "cancelled"];

// An error with an HTTP status code (400, 404, 409 ...).
// The error handler in app.js sends its message back as
// { success: false, message, data: null }.
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Turns a Firestore document into plain JSON for the browser:
// adds the id and changes Timestamps into ISO date strings.
function toPlain(doc) {
  const result = { id: doc.id };
  for (const [key, value] of Object.entries(doc.data())) {
    result[key] =
      value instanceof Timestamp ? value.toDate().toISOString() : value;
  }
  return result;
}

// Firestore document IDs can't contain "/"
function checkId(id, notFoundMessage) {
  if (typeof id !== "string" || !id || id.includes("/")) {
    throw httpError(404, notFoundMessage);
  }
}

export function createSubAdminService(db) {
  // All service requests, newest first. Optional filter by status.
  async function listServiceRequests(status) {
    if (status !== undefined && !REQUEST_STATUSES.includes(status)) {
      throw httpError(400, "Invalid status filter");
    }

    let query = db.collection("serviceRequests");
    if (status) {
      query = query.where("status", "==", status);
    }

    const snapshot = await query.get();

    // Sorted here in JavaScript, not with orderBy (INTERIM_PLAN §3 query tip)
    return snapshot.docs
      .map(toPlain)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }

  // One service request, with its customer and location for the detail page
  async function getServiceRequest(id) {
    checkId(id, "Service request not found");

    const doc = await db.collection("serviceRequests").doc(id).get();
    if (!doc.exists) {
      throw httpError(404, "Service request not found");
    }

    const request = toPlain(doc);

    const [customerDoc, locationDoc] = await Promise.all([
      request.customerId
        ? db.collection("customers").doc(request.customerId).get()
        : null,
      request.locationId
        ? db.collection("serviceLocations").doc(request.locationId).get()
        : null,
    ]);

    request.customer = customerDoc?.exists ? toPlain(customerDoc) : null;
    request.location = locationDoc?.exists ? toPlain(locationDoc) : null;

    return request;
  }

  // Active employees for the "assign employee" dropdown, sorted by name
  async function listActiveEmployees() {
    const snapshot = await db
      .collection("employees")
      .where("status", "==", "active")
      .get();

    return snapshot.docs
      .map((doc) => ({
        id: doc.id,
        fullName: doc.data().fullName,
        employeeCode: doc.data().employeeCode,
      }))
      .sort((a, b) => (a.fullName || "").localeCompare(b.fullName || ""));
  }

    // Creates an inspection AND marks the request "inspection_scheduled".
  // Both happen in one transaction: either both are saved or neither is.
  async function scheduleInspection(input, createdByUid) {
    const { requestId, employeeId, scheduledAt } = input;

    if (typeof requestId !== "string" || !requestId || requestId.includes("/")) {
      throw httpError(400, "requestId is required");
    }
    if (typeof employeeId !== "string" || !employeeId || employeeId.includes("/")) {
      throw httpError(400, "employeeId is required");
    }

    const date = new Date(scheduledAt);
    if (typeof scheduledAt !== "string" || Number.isNaN(date.getTime())) {
      throw httpError(400, "scheduledAt must be a valid date and time");
    }
    if (date <= new Date()) {
      throw httpError(400, "scheduledAt must be in the future");
    }

    const requestRef = db.collection("serviceRequests").doc(requestId);
    const employeeRef = db.collection("employees").doc(employeeId);
    const inspectionRef = db.collection("siteInspections").doc(); // new ID

    await db.runTransaction(async (transaction) => {
      // 1. Read everything first (Firestore needs reads before writes)
      const [requestDoc, employeeDoc] = await Promise.all([
        transaction.get(requestRef),
        transaction.get(employeeRef),
      ]);

      if (!requestDoc.exists) {
        throw httpError(404, "Service request not found");
      }
      if (requestDoc.data().status !== "pending") {
        throw httpError(409, "Only pending requests can be scheduled");
      }
      if (!employeeDoc.exists || employeeDoc.data().status !== "active") {
        throw httpError(400, "Employee not found or not active");
      }

      const request = requestDoc.data();

      // 2. Write both documents
      transaction.set(inspectionRef, {
        requestId,
        customerId: request.customerId,
        locationId: request.locationId,
        assignedEmployeeId: employeeId,
        scheduledAt: Timestamp.fromDate(date),
        status: "scheduled",
        findings: null,
        severity: null,
        createdByUid,
        completedAt: null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      transaction.update(requestRef, {
        status: "inspection_scheduled",
        inspectionId: inspectionRef.id,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return toPlain(await inspectionRef.get());
  }

  // All inspections, soonest first. Optional filter by status.
  async function listInspections(status) {
    if (status !== undefined && !INSPECTION_STATUSES.includes(status)) {
      throw httpError(400, "Invalid status filter");
    }

    let query = db.collection("siteInspections");
    if (status) {
      query = query.where("status", "==", status);
    }

    const snapshot = await query.get();

    return snapshot.docs
      .map(toPlain)
      .sort((a, b) => (a.scheduledAt || "").localeCompare(b.scheduledAt || ""));
  }

  // Cancels a scheduled inspection and puts its request back to "pending",
  // so the Sub Admin can schedule it again. One transaction again.
  async function cancelInspection(id) {
    checkId(id, "Inspection not found");

    const inspectionRef = db.collection("siteInspections").doc(id);

    await db.runTransaction(async (transaction) => {
      const inspectionDoc = await transaction.get(inspectionRef);

      if (!inspectionDoc.exists) {
        throw httpError(404, "Inspection not found");
      }
      if (inspectionDoc.data().status !== "scheduled") {
        throw httpError(409, "Only scheduled inspections can be cancelled");
      }

      const { requestId } = inspectionDoc.data();
      const requestRef = requestId
        ? db.collection("serviceRequests").doc(requestId)
        : null;
      const requestDoc = requestRef ? await transaction.get(requestRef) : null;

      transaction.update(inspectionRef, {
        status: "cancelled",
        updatedAt: FieldValue.serverTimestamp(),
      });

      // Only reset the request if it still points to this inspection
      if (
        requestDoc?.exists &&
        requestDoc.data().inspectionId === id &&
        requestDoc.data().status === "inspection_scheduled"
      ) {
        transaction.update(requestRef, {
          status: "pending",
          inspectionId: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    });

    return toPlain(await inspectionRef.get());
  }

    // ---------- Added on 12 Dec (customer changes + supervisor feedback) ----------

  // Changes the employee and/or the date and time of a scheduled inspection
  async function updateInspection(id, input) {
    checkId(id, "Inspection not found");

    const { employeeId, scheduledAt } = input;
    if (employeeId === undefined && scheduledAt === undefined) {
      throw httpError(400, "Send employeeId and/or scheduledAt to change");
    }

    // Only the fields that were sent are changed
    const changes = { updatedAt: FieldValue.serverTimestamp() };

    let employeeRef = null;
    if (employeeId !== undefined) {
      if (typeof employeeId !== "string" || !employeeId || employeeId.includes("/")) {
        throw httpError(400, "employeeId is required");
      }
      employeeRef = db.collection("employees").doc(employeeId);
      changes.assignedEmployeeId = employeeId;
    }

    if (scheduledAt !== undefined) {
      const date = new Date(scheduledAt);
      if (typeof scheduledAt !== "string" || Number.isNaN(date.getTime())) {
        throw httpError(400, "scheduledAt must be a valid date and time");
      }
      if (date <= new Date()) {
        throw httpError(400, "scheduledAt must be in the future");
      }
      changes.scheduledAt = Timestamp.fromDate(date);
    }

    const inspectionRef = db.collection("siteInspections").doc(id);

    await db.runTransaction(async (transaction) => {
      const [inspectionDoc, employeeDoc] = await Promise.all([
        transaction.get(inspectionRef),
        employeeRef ? transaction.get(employeeRef) : null,
      ]);

      if (!inspectionDoc.exists) {
        throw httpError(404, "Inspection not found");
      }
      if (inspectionDoc.data().status !== "scheduled") {
        throw httpError(409, "Only scheduled inspections can be changed");
      }
      if (employeeRef && (!employeeDoc.exists || employeeDoc.data().status !== "active")) {
        throw httpError(400, "Employee not found or not active");
      }

      transaction.update(inspectionRef, changes);
    });

    return toPlain(await inspectionRef.get());
  }

  // Cancels a whole service request for the customer (they phone the office).
  // Allowed while pending or inspection_scheduled; a scheduled inspection is
  // cancelled with it, in the same transaction.
  async function cancelServiceRequest(id, cancelledByUid) {
    checkId(id, "Service request not found");

    const requestRef = db.collection("serviceRequests").doc(id);

    await db.runTransaction(async (transaction) => {
      const requestDoc = await transaction.get(requestRef);
      if (!requestDoc.exists) {
        throw httpError(404, "Service request not found");
      }

      const request = requestDoc.data();
      if (!["pending", "inspection_scheduled"].includes(request.status)) {
        throw httpError(409, "Only pending or scheduled requests can be cancelled");
      }

      // Read the inspection too (reads must come before writes)
      const inspectionRef = request.inspectionId
        ? db.collection("siteInspections").doc(request.inspectionId)
        : null;
      const inspectionDoc = inspectionRef ? await transaction.get(inspectionRef) : null;

      if (inspectionDoc?.exists) {
        const inspectionStatus = inspectionDoc.data().status;
        if (inspectionStatus === "in_progress" || inspectionStatus === "completed") {
          throw httpError(409, "The inspection has already started, so the request can't be cancelled");
        }
        if (inspectionStatus === "scheduled") {
          transaction.update(inspectionRef, {
            status: "cancelled",
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }

      transaction.update(requestRef, {
        status: "cancelled",
        cancelledByUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return toPlain(await requestRef.get());
  }

  // The customer's photos for a request, ready to show in an <img>:
  // each one comes as a "data:image/...;base64,..." address
  async function listRequestPhotos(id) {
    checkId(id, "Service request not found");

    const snapshot = await db
      .collection("serviceRequestPhotos")
      .where("requestId", "==", id)
      .get();

    return snapshot.docs
      .map((doc) => {
        const photo = doc.data();
        return {
          id: doc.id,
          contentType: photo.contentType,
          sizeBytes: photo.sizeBytes,
          createdAt:
            photo.createdAt instanceof Timestamp
              ? photo.createdAt.toDate().toISOString()
              : null,
          src: `data:${photo.contentType};base64,${photo.data}`,
        };
      })
      .filter((photo) => /^image\/(jpeg|png|webp|gif)$/.test(photo.contentType || ""))
      .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  }

  return {
    listServiceRequests,
    getServiceRequest,
    listActiveEmployees,
    scheduleInspection,
    listInspections,
    cancelInspection,
    updateInspection,
    cancelServiceRequest,
    listRequestPhotos,
  };
}