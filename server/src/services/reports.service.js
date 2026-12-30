// Owner: Yasasmi (Main Admin). Management report: one read-only summary of the whole business.
// Nothing here changes data. The collections are small, so we read them and count in JavaScript.
// A date range (from / to, both "YYYY-MM-DD", Sri Lanka time) limits the activity counts.
// Stock and staff numbers are always "as of now".
import { createFeedbackService } from "./feedback.service.js";
import { createInvoicesService } from "./invoices.service.js";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const toMillis = (v) => (v?.toMillis ? v.toMillis() : 0);
const DAY = 24 * 60 * 60 * 1000;
const COLOMBO = "+05:30";

// "2026-12-01" -> start of that day in Sri Lanka, as milliseconds
function dayStart(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || "")) return null;
  // Refuse days that do not exist (2026-02-30): the date must read back the same
  const check = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== text) return null;
  return Date.parse(`${text}T00:00:00${COLOMBO}`);
}

// Count how many items have each value, e.g. count(requests, r => r.status)
function tally(items, pick, keys = []) {
  const out = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const item of items) {
    const key = pick(item);
    if (key) out[key] = (out[key] || 0) + 1;
  }
  return out;
}

export function createReportsService(db) {
  const feedbackService = createFeedbackService(db);
  const invoicesService = createInvoicesService(db);

  function readRange(from, to) {
    const start = from ? dayStart(from) : null;
    const endDay = to ? dayStart(to) : null;
    if ((from && start === null) || (to && endDay === null)) throw httpError(400, "Dates must look like 2026-12-31");
    const end = endDay === null ? null : endDay + DAY; // "to" is included
    if (start !== null && end !== null && start >= end) throw httpError(400, "The start date must be before the end date");
    return { start, end };
  }

  async function getReport({ from, to } = {}) {
    const { start, end } = readRange(from, to);
    const inRange = (ms) => (start === null || ms >= start) && (end === null || ms < end);

    const [reqSnap, inspSnap, planSnap, leaveSnap, invSnap, custSnap, empSnap, svcSnap, pestSnap, reviews, income] = await Promise.all([
      db.collection("serviceRequests").get(),
      db.collection("siteInspections").get(),
      db.collection("treatmentProposals").get(),
      db.collection("leaveRequests").get(),
      db.collection("inventoryItems").get(),
      db.collection("customers").get(),
      db.collection("employees").get(),
      db.collection("serviceCategories").get(),
      db.collection("pestCategories").get(),
      feedbackService.listAll(),
      invoicesService.financeSummary({ from, to }), // invoices and payments, same period
    ]);

    const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const serviceName = Object.fromEntries(rows(svcSnap).map((s) => [s.id, s.name]));
    const pestName = Object.fromEntries(rows(pestSnap).map((p) => [p.id, p.name]));

    // ---- service requests (by the day they were created)
    const requests = rows(reqSnap).filter((r) => inRange(toMillis(r.createdAt)));
    const byService = {};
    for (const r of requests) {
      const label = r.serviceCategoryId === "other"
        ? `Other: ${r.otherServiceCategory || "not named"}`
        : serviceName[r.serviceCategoryId] || r.serviceCategoryId || "Unknown";
      byService[label] = (byService[label] || 0) + 1;
    }
    const byPest = {};
    for (const r of requests) {
      for (const id of r.pestCategoryIds || []) {
        const label = pestName[id] || id;
        byPest[label] = (byPest[label] || 0) + 1;
      }
    }

    // ---- inspections (by the scheduled day)
    const inspections = rows(inspSnap).filter((i) => inRange(toMillis(i.scheduledAt) || toMillis(i.createdAt)));

    // ---- treatment plans (by the day the plan was created)
    const plans = rows(planSnap).filter((p) => inRange(toMillis(p.createdAt)));
    const treatments = {
      plansSent: plans.length,
      accepted: plans.filter((p) => p.status === "accepted").length,
      declined: plans.filter((p) => p.status === "declined").length,
      waitingForCustomer: plans.filter((p) => p.status === "awaiting_consent").length,
      completed: plans.filter((p) => p.status === "accepted" && p.treatmentStatus === "completed").length,
    };

    // ---- leave (by the day it was requested)
    const leaves = rows(leaveSnap).filter((l) => inRange(toMillis(l.createdAt)));

    // ---- inventory: always as of now
    const items = rows(invSnap).filter((i) => i.status !== "archived");
    const chemicals = items.filter((i) => i.itemType === "chemical");
    const lowStock = items
      .filter((i) => i.status === "active" && Number(i.quantityOnHand) <= Number(i.reorderLevel))
      .map(({ id, name, unit, quantityOnHand, reorderLevel }) => ({ id, name, unit, quantityOnHand, reorderLevel }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const inventory = {
      items: items.length,
      chemicals: chemicals.length,
      approvedChemicals: chemicals.filter((c) => c.approvalStatus === "approved").length,
      waitingForReview: chemicals.filter((c) => c.approvalStatus === "pending_review").length,
      lowStock,
    };

    // ---- staff workload: finished inspections per employee in the period
    const empName = Object.fromEntries(rows(empSnap).map((e) => [e.id, e.fullName || e.employeeCode || e.id]));
    const workload = {};
    for (const i of inspections) {
      const name = empName[i.assignedEmployeeId] || "Unassigned";
      const w = (workload[name] ||= { employee: name, assigned: 0, completed: 0 });
      w.assigned += 1;
      if (i.status === "completed") w.completed += 1;
    }

    // ---- customer reviews (by the day they were written)
    const reviewsInRange = reviews.filter((r) => inRange(r.createdAt ? Date.parse(r.createdAt) : 0));
    const published = reviewsInRange.filter((r) => r.status === "published");
    const ratings = reviewsInRange.map((r) => Number(r.rating)).filter((n) => n >= 1 && n <= 5);
    const average = ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null;

    return {
      period: { from: from || null, to: to || null },
      generatedAt: new Date().toISOString(),
      people: {
        activeCustomers: rows(custSnap).filter((c) => c.status === "active").length,
        activeEmployees: rows(empSnap).filter((e) => e.status === "active").length,
      },
      requests: {
        total: requests.length,
        byStatus: tally(requests, (r) => r.status, ["pending", "inspection_scheduled", "inspection_completed", "cancelled"]),
        byService,
        byPest,
      },
      inspections: {
        total: inspections.length,
        byStatus: tally(inspections, (i) => i.status, ["scheduled", "in_progress", "completed", "cancelled"]),
        bySeverity: tally(inspections.filter((i) => i.status === "completed"), (i) => i.severity, ["low", "medium", "high"]),
      },
      treatments,
      income,
      leave: { total: leaves.length, byStatus: tally(leaves, (l) => l.status, ["pending", "approved", "rejected"]) },
      inventory,
      workload: Object.values(workload).sort((a, b) => b.completed - a.completed || a.employee.localeCompare(b.employee)),
      reviews: {
        total: reviewsInRange.length,
        published: published.length,
        waiting: reviewsInRange.filter((r) => r.status === "pending").length,
        hidden: reviewsInRange.filter((r) => r.status === "hidden").length,
        averageRating: average,
      },
    };
  }

  return { getReport };
}
