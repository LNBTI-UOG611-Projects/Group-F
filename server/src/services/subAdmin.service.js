// Owner: Sunera (Sub Admin). The database work behind /api/sub-admin.
import { Timestamp } from "firebase-admin/firestore";

const REQUEST_STATUSES = [
  "pending",
  "inspection_scheduled",
  "inspection_completed",
  "cancelled",
];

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

  return { listServiceRequests, getServiceRequest, listActiveEmployees };
}