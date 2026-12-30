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

// ---------- Treatment plan (supervisor request) ----------
// treatmentProposals/{inspectionId}: one plan per completed inspection, sent to the customer.
//   inspectionId, requestId, customerId, locationId, assignedEmployeeId, serviceCategoryId,
//   version (1, 2, ...), items: [chemical snapshot], precautionSummary, reEntryHours,
//   householdSafety (copy of the customer's answers), warnings: [text],
//   status: "awaiting_consent" | "accepted" | "declined"   (the customer decides)
//   treatmentStatus: "not_started" | "completed"           (the employee finishes it)
// The chemicals' safety text is copied into the plan, so the customer agrees to exactly
// what they were shown, even if the chemical is edited later.

// A chemical's "extra care" codes -> the customer's household answers
const EXTRA_CARE_CHECKS = {
  children: { answer: "childrenPresent", label: "Children" },
  older_adults: { answer: "olderAdultsPresent", label: "Older adults" },
  pregnant: { answer: "pregnantPresent", label: "Someone pregnant" },
  pets: { answer: "petsPresent", label: "Pets" },
  food_areas: { answer: "foodAreasPresent", label: "Food areas" },
  breathing_problems: { answer: "breathingProblemsPresent", label: "Someone with breathing problems or allergies" },
};

// "Children at the premises: Demo Gel needs extra care for them"
function householdWarnings(items, household = {}) {
  const warnings = [];
  for (const item of items) {
    for (const code of item.extraCareFor || []) {
      const check = EXTRA_CARE_CHECKS[code];
      if (check && household[check.answer] === true) {
        warnings.push(`${check.label} at the premises: ${item.name} needs extra care.`);
      }
    }
  }
  return warnings;
}

// ---------- Employee availability (no double booking) ----------
// Two inspections for the same employee must be at least this far apart
const CLASH_HOURS = 2;

// "2026-12-23": the day in Sri Lanka time (leave dates are saved like this)
function colomboDay(date) {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

// "23 Dec 2026, 10:00" in Sri Lanka time, for error messages
function colomboTime(date) {
  return date.toLocaleString("en-GB", {
    timeZone: "Asia/Colombo",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function createSubAdminService(db) {
  // Stops a booking when the employee is on approved leave that day, or already
  // has another inspection less than CLASH_HOURS before or after this time.
  // ignoreInspectionId: when editing, the inspection being edited is skipped.
  // Must be called inside a transaction, before any write.
  async function checkEmployeeFree(transaction, employeeId, date, ignoreInspectionId) {
    const [inspections, leaves] = await Promise.all([
      transaction.get(
        db.collection("siteInspections").where("assignedEmployeeId", "==", employeeId)
      ),
      transaction.get(db.collection("leaveRequests").where("employeeId", "==", employeeId)),
    ]);

    // 1. Approved leave on that day (leave dates are "YYYY-MM-DD" strings,
    //    so they can be compared as text)
    const day = colomboDay(date);
    for (const doc of leaves.docs) {
      const leave = doc.data();
      if (leave.status === "approved" && leave.startDate <= day && day <= leave.endDate) {
        throw httpError(
          409,
          `This employee is on approved leave on ${day}. Choose another day or another employee.`
        );
      }
    }

    // 2. Another inspection too close to this time

    const gap = CLASH_HOURS * 60 * 60 * 1000; // hours -> milliseconds
    for (const doc of inspections.docs) {
      if (doc.id === ignoreInspectionId) continue;
      const other = doc.data();
      if (other.status !== "scheduled" && other.status !== "in_progress") continue;

      const otherTime = other.scheduledAt instanceof Timestamp ? other.scheduledAt.toDate() : null;
      if (otherTime && Math.abs(otherTime.getTime() - date.getTime()) < gap) {
        throw httpError(
          409,
          `This employee already has an inspection at ${colomboTime(otherTime)}. ` +
            `Choose a time at least ${CLASH_HOURS} hours apart, or another employee.`
        );
      }
    }
  }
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

    const [customerDoc, locationDoc, inspectionDoc] = await Promise.all([
      request.customerId
        ? db.collection("customers").doc(request.customerId).get()
        : null,
      request.locationId
        ? db.collection("serviceLocations").doc(request.locationId).get()
        : null,
      // The inspection too, so the Sub Admin can read the employee's findings
      request.inspectionId
        ? db.collection("siteInspections").doc(request.inspectionId).get()
        : null,
    ]);

    request.customer = customerDoc?.exists ? toPlain(customerDoc) : null;
    request.location = locationDoc?.exists ? toPlain(locationDoc) : null;
    request.inspection = inspectionDoc?.exists ? toPlain(inspectionDoc) : null;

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
      await checkEmployeeFree(transaction, employeeId, date, null);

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

      // Check the employee and time the inspection will have after the change
      const current = inspectionDoc.data();
      const newEmployeeId = employeeId ?? current.assignedEmployeeId;
      const newTime = changes.scheduledAt
        ? changes.scheduledAt.toDate()
        : current.scheduledAt.toDate();
      await checkEmployeeFree(transaction, newEmployeeId, newTime, id);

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

  // The treatment plan of one inspection, or null if there is none yet
  async function getTreatmentPlan(inspectionId) {
    checkId(inspectionId, "Inspection not found");
    const inspectionDoc = await db.collection("siteInspections").doc(inspectionId).get();
    if (!inspectionDoc.exists) throw httpError(404, "Inspection not found");

    const planDoc = await db.collection("treatmentProposals").doc(inspectionId).get();
    return planDoc.exists ? toPlain(planDoc) : null;
  }

  // Creates the plan (version 1) or changes it (version 2, 3 ...).
  // Every change needs the customer's agreement again.
  // Body: { itemIds: ["chemicalId", ...], precautionSummary: "..." }
  async function saveTreatmentPlan(inspectionId, input, createdByUid) {
    checkId(inspectionId, "Inspection not found");
    const { itemIds } = input;
    const precautionSummary =
      typeof input.precautionSummary === "string" ? input.precautionSummary.trim() : "";

    if (!Array.isArray(itemIds) || itemIds.length === 0 || itemIds.length > 10 ||
        !itemIds.every((id) => typeof id === "string" && id && !id.includes("/"))) {
      throw httpError(400, "Choose 1 to 10 chemicals");
    }
    if (precautionSummary.length < 10 || precautionSummary.length > 2000) {
      throw httpError(400, "Precautions for the customer must be 10 to 2000 characters");
    }

    const inspectionDoc = await db.collection("siteInspections").doc(inspectionId).get();
    if (!inspectionDoc.exists) throw httpError(404, "Inspection not found");
    const inspection = inspectionDoc.data();
    if (inspection.status !== "completed") {
      throw httpError(409, "A treatment plan can only be made after the inspection is completed");
    }

    const requestDoc = await db.collection("serviceRequests").doc(inspection.requestId).get();
    if (!requestDoc.exists) throw httpError(404, "Service request not found");
    const request = requestDoc.data();

    // Every chemical: active, approved, has safety details, and is allowed for this service
    const items = [];
    for (const itemId of [...new Set(itemIds)]) {
      const itemDoc = await db.collection("inventoryItems").doc(itemId).get();
      const item = itemDoc.exists ? itemDoc.data() : null;
      if (!item || item.itemType !== "chemical" || item.status !== "active" || item.approvalStatus !== "approved") {
        throw httpError(400, "Only active, approved chemicals can be used");
      }
      if (!item.safety || !Array.isArray(item.serviceCategoryIds) || item.serviceCategoryIds.length === 0) {
        throw httpError(400, `${item.name} has no safety details yet`);
      }
      // A request with "Other" service may use any approved chemical
      if (request.serviceCategoryId !== "other" && !item.serviceCategoryIds.includes(request.serviceCategoryId)) {
        throw httpError(400, `${item.name} is not assigned to this service`);
      }
      items.push({
        itemId,
        name: item.name,
        hazardLevel: item.safety.hazardLevel,
        activeIngredient: item.safety.activeIngredient || "",
        sideEffects: item.safety.sideEffects,
        precautions: item.safety.precautions,
        firstAid: item.safety.firstAid,
        reEntryHours: item.safety.reEntryHours,
        extraCareFor: item.safety.extraCareFor || [],
      });
    }

    const household = request.householdSafety || {};
    const planRef = db.collection("treatmentProposals").doc(inspectionId);

    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(planRef);
      if (existing.exists && existing.data().treatmentStatus === "completed") {
        throw httpError(409, "The treatment is already done, so the plan can't be changed");
      }

      transaction.set(planRef, {
        inspectionId,
        requestId: inspection.requestId,
        customerId: inspection.customerId,
        locationId: inspection.locationId,
        assignedEmployeeId: inspection.assignedEmployeeId,
        serviceCategoryId: request.serviceCategoryId,
        version: existing.exists ? existing.data().version + 1 : 1,
        items,
        precautionSummary,
        reEntryHours: Math.max(...items.map((item) => item.reEntryHours)),
        householdSafety: household,
        warnings: householdWarnings(items, household),
        status: "awaiting_consent", // the customer must agree (again)
        decidedAt: null,
        treatmentStatus: "not_started",
        createdByUid,
        createdAt: existing.exists ? existing.data().createdAt : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return toPlain(await planRef.get());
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
    getTreatmentPlan,
    saveTreatmentPlan,
  };
}