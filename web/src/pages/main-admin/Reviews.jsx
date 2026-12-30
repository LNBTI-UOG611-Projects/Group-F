// Owner: Yasasmi (Main Admin). Customer Reviews page (supervisor request: customer feedback).
// A customer can review a finished service. New reviews wait here; the Main Admin publishes
// them (they appear on the public home page) or hides them.
// Calls the admin API (server/src/routes/adminFeedback.routes.js):
//   GET   /api/admin/feedback               all reviews, pending first
//   PATCH /api/admin/feedback/:id/publish   show on the home page
//   PATCH /api/admin/feedback/:id/hide      keep off the home page
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import StatusBadge from "../../components/common/StatusBadge";
import Stars from "../../components/common/Stars";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useConfirm, useToast } from "../../components/common/feedback";
import "./Reviews.css";

const BASE = "/api/admin/feedback";

// Review status -> [badge code, label]. StatusBadge picks the colour from the code.
const STATUS = {
  pending: ["pending", "Waiting for you"],
  published: ["approved", "Shown on website"],
  hidden: ["archived", "Hidden"],
};

const FILTERS = [
  { key: "pending", label: "Waiting" },
  { key: "published", label: "Published" },
  { key: "hidden", label: "Hidden" },
];

// "2026-12-12T10:00:00.000Z" -> "12 Dec 2026"
function formatDate(iso) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "-";
}

function Reviews() {
  const confirm = useConfirm(); // our own confirmation pop-up
  const toast = useToast();     // success messages in the corner

  const [reviews, setReviews] = useState([]);
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(""); // the review being changed

  // READ: all reviews
  useEffect(() => {
    api.get(BASE)
      .then(setReviews)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const count = (key) => reviews.filter((r) => r.status === key).length;
  const shown = reviews.filter((r) => r.status === filter);

  // UPDATE: publish or hide one review (after our own confirmation pop-up)
  async function decide(review, action) {
    const publish = action === "publish";
    const ok = await confirm({
      title: publish ? "Show this review on the website?" : "Hide this review?",
      message: publish
        ? `Everyone who visits the home page will see this review, with the name "${review.customerName}".`
        : "It will not appear on the home page. You can show it again later.",
      confirmLabel: publish ? "Show on website" : "Hide review",
      tone: publish ? "primary" : "danger",
    });
    if (!ok) return;

    setError("");
    setBusyId(review.id);
    try {
      const saved = await api.patch(`${BASE}/${review.id}/${action}`);
      setReviews((list) => list.map((r) => (r.id === saved.id ? saved : r)));
      toast.success(publish ? "Review is now on the website" : "Review hidden");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <Card title="Customer Reviews">
      <p className="text-muted rv-intro">
        Customers can review a service after its treatment is finished. A review is shown on the
        home page only after you publish it. Only the first name and the first letter of the last
        name are shown to visitors.
      </p>

      <div className="rv-filters" role="tablist">
        {FILTERS.map((f) => (
          <Button key={f.key} small variant={f.key === filter ? "primary" : "secondary"}
            role="tab" aria-selected={f.key === filter} onClick={() => setFilter(f.key)}>
            {f.label} ({count(f.key)})
          </Button>
        ))}
      </div>

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner />
      ) : shown.length === 0 ? (
        !error && (
          <EmptyState
            message={
              reviews.length === 0
                ? "No reviews yet. They appear here after a customer's treatment is finished and they rate the service."
                : filter === "pending"
                  ? "Nothing is waiting for you."
                  : "No reviews in this group."
            }
          />
        )
      ) : (
        <ul className="rv-list">
          {shown.map((review) => {
            const [code, label] = STATUS[review.status];
            return (
              <li key={review.id} className="rv-item">
                <div className="rv-head">
                  <Stars value={review.rating} />
                  <span className="rv-score">{review.rating} / 5</span>
                  <StatusBadge status={code} label={label} />
                </div>

                {review.comment ? (
                  <p className="rv-comment">{review.comment}</p>
                ) : (
                  <p className="rv-comment text-muted">No comment, stars only.</p>
                )}

                <p className="rv-meta text-muted">
                  <strong>{review.customerFullName || review.customerName}</strong>
                  {review.customerFullName && <> (shown as {review.customerName})</>}
                  {" · "}{review.serviceName}{" · "}{formatDate(review.createdAt)}
                </p>

                <div className="rv-actions">
                  {review.status !== "published" && (
                    <Button small disabled={busyId === review.id} onClick={() => decide(review, "publish")}>
                      Show on website
                    </Button>
                  )}
                  {review.status !== "hidden" && (
                    <Button small variant={review.status === "published" ? "secondary" : "ghost"}
                      disabled={busyId === review.id} onClick={() => decide(review, "hide")}>
                      Hide
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export default Reviews;
