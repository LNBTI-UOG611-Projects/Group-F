// Owner: Yasasmi (Main Admin).
// Dashboard counts and leave request approval (INTERIM_PLAN §3–§4).
import { FieldValue } from "firebase-admin/firestore";

// An error that carries the HTTP status code the route should send.
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Firestore timestamp -> milliseconds (0 if missing), for sorting
const toMillis = (value) => (value?.toMillis ? value.toMillis() : 0);

const REQUEST_STATUSES = ["pending", "inspection_scheduled", "inspection_completed", "cancelled"];
const LEAVE_STATUSES = ["pending", "approved", "rejected"];

export function createAdminService(db) {
  // DASHBOARD: counts for the Main Admin home page.
  // The collections are small, so we read them and count in JavaScript.
  async function getDashboard() {
    const [requests, leaves, inventory, customers, employees] = await Promise.all([
      db.collection("serviceRequests").get(),
      db.collection("leaveRequests").where("status", "==", "pending").get(),
      db.collection("inventoryItems").where("status", "==", "active").get(),
      db.collection("customers").where("status", "==", "active").get(),
      db.collection("employees").where("status", "==", "active").get(),
    ]);

    // Start every status at 0, then add 1 for each request
    const requestsByStatus = Object.fromEntries(REQUEST_STATUSES.map((s) => [s, 0]));
    for (const doc of requests.docs) {
      const status = doc.data().status;
      if (status in requestsByStatus) requestsByStatus[status] += 1;
    }

    // Low stock: quantity on hand is at or below the reorder level
    const lowStockItems = inventory.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((item) => item.quantityOnHand <= item.reorderLevel)
      .map(({ id, name, unit, quantityOnHand, reorderLevel }) => ({
        id, name, unit, quantityOnHand, reorderLevel,
      }));

    return {
      totalRequests: requests.size,
      requestsByStatus,
      pendingLeaveRequests: leaves.size,
      activeCustomers: customers.size,
      activeEmployees: employees.size,
      lowStockCount: lowStockItems.length,
      lowStockItems,
    };
  }

  // LEAVE (read): all leave requests, or only one status (?status=pending).
  // Adds the employee's name so the page can show who asked.
  async function listLeaveRequests(status) {
    if (status !== undefined && !LEAVE_STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${LEAVE_STATUSES.join(", ")}`);
    }

    const query = status
      ? db.collection("leaveRequests").where("status", "==", status)
      : db.collection("leaveRequests");

    const [leaves, employees] = await Promise.all([
      query.get(),
      db.collection("employees").get(),
    ]);

    const names = Object.fromEntries(employees.docs.map((doc) => [doc.id, doc.data().fullName]));

    return leaves.docs
      .map((doc) => ({
        id: doc.id,
        ...doc.data(),
        employeeName: names[doc.data().employeeId] || "Unknown employee",
      }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)); // newest first
  }

  // LEAVE (update): approve or reject a pending request
  async function reviewLeaveRequest(id, input = {}, reviewerUid) {
    const { status } = input;

    if (status !== "approved" && status !== "rejected") {
      throw httpError(400, 'Status must be "approved" or "rejected"');
    }

    const ref = db.collection("leaveRequests").doc(id);

    // A transaction makes sure nobody else changed it at the same moment
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);

      if (!existing.exists) throw httpError(404, "Leave request not found");
      if (existing.data().status !== "pending") {
        throw httpError(409, "Only pending leave requests can be approved or rejected");
      }

      transaction.update(ref, {
        status,
        reviewedByUid: reviewerUid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    const updated = await ref.get();
    return { id: updated.id, ...updated.data() };
  }

  return { getDashboard, listLeaveRequests, reviewLeaveRequest };
}
