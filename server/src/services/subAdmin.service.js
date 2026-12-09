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

  return {
    listServiceRequests,
    getServiceRequest,
    listActiveEmployees,
    scheduleInspection,
    listInspections,
    cancelInspection,
  };
}