// Owner: Sasindi (Employee).
// All database work for the Employee role: my inspections and my leave requests.
// The routes file (routes/employee.routes.js) calls these functions.
// Field and status names follow INTERIM_PLAN section 3 exactly.
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { db } from "../config/firebaseAdmin.js";

const SEVERITIES = ["low", "medium", "high"];
const LEAVE_TYPES = ["one_day", "half_day", "multiple_days"]; // how long
const LEAVE_CATEGORIES = ["annual", "sick", "casual", "other"]; // what kind
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/; // e.g. 2026-12-15
const MAX_UPDATES = 50; // progress notes per inspection

// Makes an Error with an HTTP status. app.js turns it into
// { success: false, message, data: null }.
// 400 = bad input, 404 = not found (or not mine), 409 = wrong status for this action.
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Timestamps become text like "2026-12-10T09:00:00.000Z" so the browser can show them.
// Also works inside lists (e.g. each progress update has its own createdAt).
function toPlainValue(value) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(toPlainValue);
  if (value && typeof value === "object") {
    const result = {};
    for (const [key, inner] of Object.entries(value)) result[key] = toPlainValue(inner);
    return result;
  }
  return value;
}

// Firestore document -> plain object with its id.
function toPlain(doc) {
  return { id: doc.id, ...toPlainValue(doc.data()) };
}

// Adds the location and the customer's request to an inspection,
// so the employee knows where to go and what the problem is.
async function addDetails(inspection) {
  const [locationDoc, requestDoc] = await Promise.all([
    inspection.locationId
      ? db.collection("serviceLocations").doc(inspection.locationId).get()
      : null,
    inspection.requestId
      ? db.collection("serviceRequests").doc(inspection.requestId).get()
      : null,
  ]);

  const location = locationDoc?.exists ? locationDoc.data() : null;
  const request = requestDoc?.exists ? requestDoc.data() : null;

  return {
    ...inspection,
    location: location
      ? {
          name: location.name,
          addressLine1: location.addressLine1,
          city: location.city,
          contactPerson: location.contactPerson,
          contactNumber: location.contactNumber,
        }
      : null,
    request: request
      ? {
          serviceCategoryId: request.serviceCategoryId,
          pestCategoryIds: request.pestCategoryIds || [],
          description: request.description,
          priority: request.priority,
          status: request.status,
          householdSafety: request.householdSafety || null, // who is at the premises
        }
      : null,
  };
}

// ---------- Inspections ----------

// All inspections assigned to me, earliest first.
// Only a where() filter, then we sort in JavaScript (no Firestore index needed).
export async function getMyInspections(employeeId) {
  const snapshot = await db
    .collection("siteInspections")
    .where("assignedEmployeeId", "==", employeeId)
    .get();

  const inspections = snapshot.docs
    .map(toPlain)
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)));

  return Promise.all(inspections.map(addDetails));
}

// One inspection, only if it is assigned to me.
// Also adds the treatment plan (chemicals, precautions, the customer's answer) if there is one.
export async function getMyInspection(employeeId, inspectionId) {
  const doc = await db.collection("siteInspections").doc(inspectionId).get();

  if (!doc.exists || doc.data().assignedEmployeeId !== employeeId) {
    throw httpError(404, "Inspection not found");
  }

  const planDoc = await db.collection("treatmentProposals").doc(inspectionId).get();
  const treatmentPlan =
    planDoc.exists && planDoc.data().assignedEmployeeId === employeeId ? toPlain(planDoc) : null;

  return { ...(await addDetails(toPlain(doc))), treatmentPlan };
}

// ---------- Treatment (supervisor request) ----------
// The Sub Admin's plan (treatmentProposals/{inspectionId}) must be accepted by the customer.
// Before marking the treatment done, I confirm every safety check below.
export const TREATMENT_CHECKS = [
  "explainedToCustomer",  // I explained the precautions and the stay-out time to the customer
  "peoplePetsAway",       // children, other people and pets are away from the area
  "foodCovered",          // food, dishes and water are covered or removed
  "protectiveEquipment",  // I wore the protective equipment
  "areaLeftSafe",         // I cleaned up and left the area safe
];

// accepted plan -> treatmentStatus "completed"
export async function completeTreatment(employeeId, inspectionId, input = {}) {
  const checks = input.checks || {};
  if (!TREATMENT_CHECKS.every((key) => checks[key] === true)) {
    throw httpError(400, "Please confirm every safety check before finishing");
  }

  const planRef = db.collection("treatmentProposals").doc(inspectionId);

  await db.runTransaction(async (t) => {
    const planDoc = await t.get(planRef);

    if (!planDoc.exists || planDoc.data().assignedEmployeeId !== employeeId) {
      throw httpError(404, "Treatment plan not found");
    }
    const plan = planDoc.data();

    if (plan.status !== "accepted") {
      throw httpError(409, "The customer has not agreed to this plan. Do not use any chemicals.");
    }
    if (plan.treatmentStatus === "completed") {
      throw httpError(409, "This treatment is already marked as done");
    }

    t.update(planRef, {
      treatmentStatus: "completed",
      treatmentCompletedAt: FieldValue.serverTimestamp(),
      treatmentCompletedByEmployeeId: employeeId,
      precautionsChecked: TREATMENT_CHECKS,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return getMyInspection(employeeId, inspectionId);
}

// scheduled -> in_progress
export async function startInspection(employeeId, inspectionId) {
  const ref = db.collection("siteInspections").doc(inspectionId);

  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);

    if (!doc.exists || doc.data().assignedEmployeeId !== employeeId) {
      throw httpError(404, "Inspection not found");
    }
    if (doc.data().status !== "scheduled") {
      throw httpError(409, "Only a scheduled inspection can be started");
    }

    const now = FieldValue.serverTimestamp();

    t.update(ref, {
      status: "in_progress",
      startedAt: now, // when the employee arrived and started
      updatedAt: now,
    });
  });

  return getMyInspection(employeeId, inspectionId);
}

// Adds a short progress note while the inspection is in progress,
// e.g. "Checked the kitchen, droppings found near the store room".
// Notes are kept in a list on the inspection: progressUpdates [{ note, createdAt }].
export async function addInspectionUpdate(employeeId, inspectionId, input = {}) {
  const note = typeof input.note === "string" ? input.note.trim() : "";

  if (note.length < 3) {
    throw httpError(400, "Please write an update (at least 3 characters)");
  }
  if (note.length > 500) {
    throw httpError(400, "An update must be 500 characters or less");
  }

  const ref = db.collection("siteInspections").doc(inspectionId);

  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);

    if (!doc.exists || doc.data().assignedEmployeeId !== employeeId) {
      throw httpError(404, "Inspection not found");
    }
    if (doc.data().status !== "in_progress") {
      throw httpError(409, "You can only add updates while the inspection is in progress");
    }
    if ((doc.data().progressUpdates || []).length >= MAX_UPDATES) {
      throw httpError(409, `An inspection can have at most ${MAX_UPDATES} updates`);
    }

    t.update(ref, {
      // arrayUnion adds one item to the list without replacing the others.
      // serverTimestamp() is not allowed inside a list, so we use the server's clock.
      progressUpdates: FieldValue.arrayUnion({ note, createdAt: Timestamp.now() }),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return getMyInspection(employeeId, inspectionId);
}

// in_progress -> completed, and the customer's request -> inspection_completed.
// Both changes happen in ONE transaction: either both are saved or neither is.
export async function completeInspection(employeeId, inspectionId, input = {}) {
  const findings = typeof input.findings === "string" ? input.findings.trim() : "";
  const { severity } = input;

  if (!findings) {
    throw httpError(400, "Findings are required");
  }
  if (findings.length > 2000) {
    throw httpError(400, "Findings must be 2000 characters or less");
  }
  if (!SEVERITIES.includes(severity)) {
    throw httpError(400, "Severity must be low, medium or high");
  }

  const ref = db.collection("siteInspections").doc(inspectionId);

  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);

    if (!doc.exists || doc.data().assignedEmployeeId !== employeeId) {
      throw httpError(404, "Inspection not found");
    }

    const inspection = doc.data();

    if (inspection.status !== "in_progress") {
      throw httpError(409, "Start the inspection before completing it");
    }
    if (!inspection.requestId) {
      throw httpError(409, "This inspection is not linked to a service request");
    }

    const requestRef = db.collection("serviceRequests").doc(inspection.requestId);
    const requestDoc = await t.get(requestRef);

    if (!requestDoc.exists) {
      throw httpError(409, "The service request for this inspection was not found");
    }

    const now = FieldValue.serverTimestamp();

    t.update(ref, {
      status: "completed",
      findings,
      severity,
      completedAt: now,
      updatedAt: now,
    });
    t.update(requestRef, {
      status: "inspection_completed",
      updatedAt: now,
    });
  });

  return getMyInspection(employeeId, inspectionId);
}

// ---------- Leave requests ----------

// True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-31).
function isRealDate(text) {
  if (typeof text !== "string" || !DATE_PATTERN.test(text)) {
    return false;
  }
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

// Today's date in Sri Lanka as YYYY-MM-DD (the server may run in another time zone).
function todayInColombo() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

// All my leave requests, newest first.
export async function getMyLeaveRequests(employeeId) {
  const snapshot = await db
    .collection("leaveRequests")
    .where("employeeId", "==", employeeId)
    .get();

  return snapshot.docs
    .map(toPlain)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function createLeaveRequest(employeeId, input = {}) {
  const { leaveCategory, leaveType, startDate } = input;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";

  if (!LEAVE_CATEGORIES.includes(leaveCategory)) {
    throw httpError(400, "Leave category must be annual, sick, casual or other");
  }
  if (!LEAVE_TYPES.includes(leaveType)) {
    throw httpError(400, "Leave type must be one_day, half_day or multiple_days");
  }
  if (!isRealDate(startDate)) {
    throw httpError(400, "Start date must be a date like 2026-12-15");
  }
  // YYYY-MM-DD text compares in date order
  if (startDate < todayInColombo()) {
    throw httpError(400, "Leave cannot start in the past");
  }

  // One day and half day leave start and end on the same day.
  const endDate = leaveType === "multiple_days" ? input.endDate : startDate;

  if (!isRealDate(endDate)) {
    throw httpError(400, "End date must be a date like 2026-12-16");
  }
  if (leaveType === "multiple_days" && endDate <= startDate) {
    throw httpError(400, "End date must be after the start date");
  }
  if (!reason) {
    throw httpError(400, "Reason is required");
  }
  if (reason.length > 500) {
    throw httpError(400, "Reason must be 500 characters or less");
  }

  // No two active leave requests on the same day.
  // Two date ranges overlap when each one starts before (or when) the other ends.
  const mine = await db
    .collection("leaveRequests")
    .where("employeeId", "==", employeeId)
    .get();

  const clash = mine.docs
    .map((doc) => doc.data())
    .some(
      (other) =>
        (other.status === "pending" || other.status === "approved") &&
        other.startDate <= endDate &&
        startDate <= other.endDate
    );

  if (clash) {
    throw httpError(409, "You already have a pending or approved leave request on these dates");
  }

  const now = FieldValue.serverTimestamp();

  const ref = await db.collection("leaveRequests").add({
    employeeId, // always from the login token, never from the browser
    leaveCategory, // annual | sick | casual | other
    leaveType, // one_day | half_day | multiple_days
    startDate,
    endDate,
    reason,
    status: "pending",
    reviewedByUid: null, // set by the Main Admin when approving or rejecting
    createdAt: now,
    updatedAt: now,
  });

  return toPlain(await ref.get());
}

// pending -> cancelled (we never delete records)
export async function cancelLeaveRequest(employeeId, leaveId) {
  const ref = db.collection("leaveRequests").doc(leaveId);

  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);

    if (!doc.exists || doc.data().employeeId !== employeeId) {
      throw httpError(404, "Leave request not found");
    }
    if (doc.data().status !== "pending") {
      throw httpError(409, "Only a pending leave request can be cancelled");
    }

    t.update(ref, {
      status: "cancelled",
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return toPlain(await ref.get());
}