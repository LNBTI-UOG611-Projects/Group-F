// Owner: Yasasmi (Main Admin).
// Dashboard counts and leave request approval (INTERIM_PLAN §3–§4).
import { FieldValue } from "firebase-admin/firestore";
import { createDocumentsService } from "./documents.service.js";
import { createFeedbackService } from "./feedback.service.js";

// An error that carries the HTTP status code the route should send.
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Firestore timestamp -> milliseconds (0 if missing), for sorting
const toMillis = (value) => (value?.toMillis ? value.toMillis() : 0);

// Firestore timestamp -> ISO text (null if missing), for the activity feed
const toIso = (value) => (value?.toMillis ? new Date(value.toMillis()).toISOString() : null);

const ACTIVITY_LIMIT = 8;
const LEAVE_TYPE_TEXT = { one_day: "one-day", half_day: "half-day", multiple_days: "multi-day" };

const REQUEST_STATUSES = ["pending", "inspection_scheduled", "inspection_completed", "cancelled"];
const LEAVE_STATUSES = ["pending", "approved", "rejected"];

export function createAdminService(db) {
  // The Safety Documents rules (expired / expiring soon) live in documents.service.js.
  // The dashboard reuses them, so both pages always agree.
  const documentsService = createDocumentsService(db);
  const feedbackService = createFeedbackService(db);

  // DASHBOARD: counts for the Main Admin home page.
  // The collections are small, so we read them and count in JavaScript.
  async function getDashboard() {
    const [requests, leaves, inventory, customers, employees, allDocuments, pendingReviews] = await Promise.all([
      db.collection("serviceRequests").get(),
      db.collection("leaveRequests").where("status", "==", "pending").get(),
      db.collection("inventoryItems").where("status", "==", "active").get(),
      db.collection("customers").where("status", "==", "active").get(),
      db.collection("employees").where("status", "==", "active").get(),
      documentsService.listAll(), // already sorted: expired first, then soonest expiry
      feedbackService.pendingCount(), // customer reviews waiting for the Main Admin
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

    // Safety documents that need the Main Admin: expired, expiring within 30 days, or not yet reviewed
    const activeDocuments = allDocuments.filter((d) => d.status === "active");
    const needsAttention = activeDocuments.filter(
      (d) => d.expiryState === "expired" || d.expiryState === "expiring_soon" || d.verificationStatus === "pending"
    );
    const documents = {
      total: activeDocuments.length,
      expired: activeDocuments.filter((d) => d.expiryState === "expired").length,
      expiringSoon: activeDocuments.filter((d) => d.expiryState === "expiring_soon").length,
      needsReview: activeDocuments.filter((d) => d.verificationStatus === "pending").length,
      // the first 5 to show by name on the dashboard
      attention: needsAttention.slice(0, 5).map(({ id, title, expiryState, daysToExpiry, verificationStatus }) => ({
        id, title, expiryState, daysToExpiry, verificationStatus,
      })),
    };

    const recentActivity = await getRecentActivity();

    return {
      totalRequests: requests.size,
      requestsByStatus,
      pendingLeaveRequests: leaves.size,
      activeCustomers: customers.size,
      activeEmployees: employees.size,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      documents,
      pendingReviews,
      recentActivity,
    };
  }

  // RECENT ACTIVITY: the newest things that happened, from 4 collections, newest first.
  // Only what the Main Admin can act on or wants to know: new customers, new service
  // requests, leave requests and customer reviews. Sorting is done here in JavaScript.
  async function getRecentActivity(limit = ACTIVITY_LIMIT) {
    const [customers, requests, leaves, employees, categories, reviews] = await Promise.all([
      db.collection("customers").get(),
      db.collection("serviceRequests").get(),
      db.collection("leaveRequests").get(),
      db.collection("employees").get(),
      db.collection("serviceCategories").get(),
      db.collection("feedbacks").get(),
    ]);

    const customerName = Object.fromEntries(customers.docs.map((d) => [d.id, d.data().displayName]));
    const employeeName = Object.fromEntries(employees.docs.map((d) => [d.id, d.data().fullName]));
    const serviceName = Object.fromEntries(categories.docs.map((d) => [d.id, d.data().name]));

    const items = [];

    for (const doc of customers.docs) {
      const c = doc.data();
      items.push({
        id: `customer-${doc.id}`,
        type: "customer",
        text: `${c.displayName || "A new customer"} created an account`,
        at: toIso(c.createdAt),
        link: "/main-admin/users",
      });
    }

    for (const doc of requests.docs) {
      const r = doc.data();
      const service =
        r.serviceCategoryId === "other"
          ? `Other: ${r.otherServiceCategory || "not named"}`
          : serviceName[r.serviceCategoryId] || "a service";
      items.push({
        id: `request-${doc.id}`,
        type: "request",
        text: `${customerName[r.customerId] || "A customer"} requested ${service}`,
        at: toIso(r.createdAt),
        link: null, // requests are handled by the Sub Admin
      });
    }

    for (const doc of leaves.docs) {
      const l = doc.data();
      const kind = LEAVE_TYPE_TEXT[l.leaveType] || "";
      items.push({
        id: `leave-${doc.id}`,
        type: "leave",
        text: `${employeeName[l.employeeId] || "An employee"} asked for ${kind ? `${kind} ` : ""}leave${
          l.status && l.status !== "pending" ? ` (${l.status})` : ""
        }`,
        at: toIso(l.createdAt),
        link: "/main-admin/leave-requests",
      });
    }

    for (const doc of reviews.docs) {
      const f = doc.data();
      items.push({
        id: `review-${doc.id}`,
        type: "review",
        text: `${f.customerName || "A customer"} rated ${f.serviceName || "a service"} ${f.rating} out of 5`,
        at: toIso(f.createdAt),
        link: "/main-admin/reviews",
      });
    }

    return items
      .filter((item) => item.at) // an item without a date can't be placed in time
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, limit);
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
