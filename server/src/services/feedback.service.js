// Owner: Yasasmi (Main Admin). Customer reviews (supervisor request: "feedbacks" on the home page).
//
// A customer can review a service once its treatment is finished (the employee marked the
// accepted treatment plan "completed"). One review per job. A review starts "pending";
// the Main Admin publishes it or hides it. Only published reviews appear on the home page.
//
// feedbacks/{inspectionId}: one document per finished job, so a second review is impossible
//   inspectionId, requestId, customerId, customerName (shortened, e.g. "Nadeesha P."),
//   customerFullName (only the Main Admin sees it), serviceName, rating (1-5), comment,
//   status "pending" | "published" | "hidden", createdAt,
//   moderatedAt, moderatedBy, publishedAt
import { FieldValue } from "firebase-admin/firestore";

const COMMENT_MAX = 500;
const PUBLIC_LIMIT = 12; // reviews shown on the home page

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const toIso = (value) => (value?.toDate ? value.toDate().toISOString() : null);
const toMillis = (value) => (value?.toMillis ? value.toMillis() : 0);

// "Nadeesha Perera" -> "Nadeesha P."   "Nadeesha" -> "Nadeesha"
// The public page never shows a full name, phone number or email.
export function shortName(fullName) {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A customer";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

// Control characters and extra blank lines out; the page shows the text as plain text
function cleanComment(value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throw httpError(400, "Comment must be text");
  const text = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length > COMMENT_MAX) throw httpError(400, `Comment must be ${COMMENT_MAX} characters or less`);
  return text;
}

export function createFeedbackService(db) {
  // "Pest Control", or "Other: Bird netting" when the customer typed their own service
  async function serviceNameFor(requestId, serviceCategoryId) {
    const requestDoc = requestId ? await db.collection("serviceRequests").doc(requestId).get() : null;
    const request = requestDoc?.exists ? requestDoc.data() : {};
    if (serviceCategoryId === "other" || request.serviceCategoryId === "other") {
      return request.otherServiceCategory ? `Other: ${request.otherServiceCategory}` : "Other service";
    }
    const id = serviceCategoryId || request.serviceCategoryId;
    const category = id ? await db.collection("serviceCategories").doc(id).get() : null;
    return category?.exists ? category.data().name : "Service";
  }

  const isFinished = (plan) => plan.status === "accepted" && plan.treatmentStatus === "completed";

  // ---------- Customer ----------

  // The customer's finished jobs, each with their review (or null)
  async function listMine(customerId) {
    const [plans, reviews] = await Promise.all([
      db.collection("treatmentProposals").where("customerId", "==", customerId).get(),
      db.collection("feedbacks").where("customerId", "==", customerId).get(),
    ]);
    const reviewByJob = new Map(reviews.docs.map((doc) => [doc.id, doc.data()]));

    const finished = plans.docs.filter((doc) => isFinished(doc.data()));
    const rows = await Promise.all(
      finished.map(async (doc) => {
        const plan = doc.data();
        const review = reviewByJob.get(doc.id);
        return {
          inspectionId: doc.id,
          serviceName: await serviceNameFor(plan.requestId, plan.serviceCategoryId),
          completedAt: toIso(plan.treatmentCompletedAt),
          feedback: review
            ? { rating: review.rating, comment: review.comment, status: review.status, createdAt: toIso(review.createdAt) }
            : null,
          _sort: toMillis(plan.treatmentCompletedAt),
        };
      })
    );
    return rows.sort((a, b) => b._sort - a._sort).map(({ _sort, ...row }) => row);
  }

  // Save a review for one finished job
  async function submit(customerId, body = {}) {
    const inspectionId = typeof body.inspectionId === "string" ? body.inspectionId.trim() : "";
    if (!inspectionId) throw httpError(400, "Choose the service you want to review");

    const rating = body.rating;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw httpError(400, "Please choose a rating from 1 to 5 stars");
    }
    const comment = cleanComment(body.comment);

    const planRef = db.collection("treatmentProposals").doc(inspectionId);
    const planDoc = await planRef.get();
    // Someone else's job looks the same as a job that does not exist
    if (!planDoc.exists || planDoc.data().customerId !== customerId) {
      throw httpError(404, "Service not found");
    }
    const plan = planDoc.data();
    if (!isFinished(plan)) {
      throw httpError(409, "You can review a service after its treatment is finished");
    }

    const customerDoc = await db.collection("customers").doc(customerId).get();
    const fullName = customerDoc.exists ? customerDoc.data().displayName : "";
    const serviceName = await serviceNameFor(plan.requestId, plan.serviceCategoryId);

    const reviewRef = db.collection("feedbacks").doc(inspectionId);
    try {
      // create() fails when the document exists, so a second review is refused even if
      // two taps arrive at the same moment
      await reviewRef.create({
        inspectionId,
        requestId: plan.requestId || null,
        customerId,
        customerName: shortName(fullName),
        customerFullName: fullName || "",
        serviceName,
        rating,
        comment,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
        moderatedAt: null,
        moderatedBy: null,
        publishedAt: null,
      });
    } catch (error) {
      if (error.status) throw error;
      if (error.code === 6 || /already exists/i.test(error.message || "")) {
        throw httpError(409, "You have already reviewed this service");
      }
      throw error;
    }

    return { inspectionId, rating, comment, status: "pending" };
  }

  // ---------- Main Admin ----------

  const toAdminRow = (doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      customerName: d.customerName,
      customerFullName: d.customerFullName,
      serviceName: d.serviceName,
      rating: d.rating,
      comment: d.comment,
      status: d.status,
      createdAt: toIso(d.createdAt),
      moderatedAt: toIso(d.moderatedAt),
    };
  };

  // Pending first (they need an answer), then newest first
  async function listAll() {
    const snap = await db.collection("feedbacks").get();
    return snap.docs
      .sort((a, b) => {
        const A = a.data(), B = b.data();
        if ((A.status === "pending") !== (B.status === "pending")) return A.status === "pending" ? -1 : 1;
        return toMillis(B.createdAt) - toMillis(A.createdAt);
      })
      .map(toAdminRow);
  }

  async function pendingCount() {
    const snap = await db.collection("feedbacks").where("status", "==", "pending").get();
    return snap.size;
  }

  // pending -> published | hidden;  published -> hidden;  hidden -> published
  async function moderate(id, status, adminUid) {
    if (!["published", "hidden"].includes(status)) throw httpError(400, "Status must be published or hidden");

    const ref = db.collection("feedbacks").doc(id);
    await db.runTransaction(async (t) => {
      const doc = await t.get(ref);
      if (!doc.exists) throw httpError(404, "Review not found");
      if (doc.data().status === status) throw httpError(409, `This review is already ${status}`);

      const update = { status, moderatedAt: FieldValue.serverTimestamp(), moderatedBy: adminUid };
      if (status === "published") update.publishedAt = FieldValue.serverTimestamp();
      t.update(ref, update);
    });
    return toAdminRow(await ref.get());
  }

  // ---------- Public (home page) ----------

  // Only published reviews, and only the shortened name. No ids, emails or phone numbers.
  async function listPublic() {
    const snap = await db.collection("feedbacks").where("status", "==", "published").get();
    const reviews = snap.docs
      .map((doc) => doc.data())
      .sort((a, b) => toMillis(b.publishedAt) - toMillis(a.publishedAt));

    const count = reviews.length;
    const average = count === 0 ? 0 : Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / count) * 10) / 10;

    return {
      summary: { count, average },
      items: reviews.slice(0, PUBLIC_LIMIT).map((r) => ({
        rating: r.rating,
        comment: r.comment,
        customerName: r.customerName,
        serviceName: r.serviceName,
        date: toIso(r.publishedAt),
      })),
    };
  }

  return { listMine, submit, listAll, pendingCount, moderate, listPublic };
}
