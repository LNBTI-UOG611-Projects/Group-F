// Owner: Dulni (Customer). "Rate Our Service": review a service after its treatment is finished.
// Supervisor request: show customer feedback on the home page. A review starts as "pending";
// the Main Admin checks it and only then shows it on the website.
// Calls the feedback API (server/src/routes/feedback.routes.js, owner Yasasmi):
//   GET  /api/feedback/mine   my finished services, each with my review or null
//   POST /api/feedback        { inspectionId, rating (1-5), comment }  -> 409 if already reviewed
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Card from "../../components/common/Card";
import Button from "../../components/common/Button";
import StatusBadge from "../../components/common/StatusBadge";
import Stars from "../../components/common/Stars";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import EmptyState from "../../components/common/EmptyState";
import ErrorMessage from "../../components/common/ErrorMessage";
import { useToast } from "../../components/common/feedback";
import "./ServiceReviews.css";

const COMMENT_MAX = 500; // same limit as the server

// Review status -> [badge code, words for the customer]
const STATUS = {
  pending: ["pending", "Being checked"],
  published: ["approved", "Shown on our website"],
  hidden: ["archived", "Not shown"],
};

// Words shown next to the stars while choosing
const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

// "2026-12-20T09:00:00.000Z" -> "20 Dec 2026"
const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { dateStyle: "medium" }) : "-");

// The form for one finished service that has no review yet
function ReviewForm({ job, onSaved }) {
  const toast = useToast();
  const [rating, setRating] = useState(0); // 0 = not chosen yet
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (rating === 0) return setError("Please choose a rating from 1 to 5 stars.");
    setSaving(true);
    setError("");
    try {
      await api.post("/api/feedback", { inspectionId: job.inspectionId, rating, comment });
      toast.success("Thank you! Your review will appear on our website once it has been checked.");
      onSaved(); // reload the list: this job now shows my review
    } catch (err) {
      setError(err.message); // e.g. "You have already reviewed this service"
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="cr-form">
      {/* Star picker: 5 radio buttons, so it also works with the keyboard (arrow keys) */}
      <fieldset className="cr-rating">
        <legend className="cu-label">Your rating *</legend>
        <div className="cr-star-row">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={n <= rating ? "cr-star cr-star-on" : "cr-star"}>
              <input
                type="radio"
                name={`rating-${job.inspectionId}`}
                value={n}
                checked={rating === n}
                onChange={() => {
                  setRating(n);
                  setError(""); // a star is chosen, so the "choose a rating" message can go
                }}
              />
              <span aria-hidden="true">★</span>
              <span className="cr-only">{n} star{n === 1 ? "" : "s"}</span>
            </label>
          ))}
          <span className="cr-rating-word text-muted">{RATING_WORDS[rating]}</span>
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor={`comment-${job.inspectionId}`}>Comment (optional)</label>
        <textarea
          id={`comment-${job.inspectionId}`}
          rows={3}
          maxLength={COMMENT_MAX}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          placeholder="How was the service? Was the team on time and helpful?"
        />
        <span className="text-muted cr-count">{comment.length} / {COMMENT_MAX}</span>
      </div>

      <ErrorMessage message={error} />
      <div className="cr-actions">
        <Button type="submit" disabled={saving}>{saving ? "Sending..." : "Send review"}</Button>
      </div>
    </form>
  );
}

function ServiceReviews() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Changing reloadKey loads the list again (after a review is sent)
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    let ignore = false; // an old, slow reply must not overwrite a newer one
    api
      .get("/api/feedback/mine")
      .then((data) => {
        if (!ignore) {
          setJobs(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const waiting = jobs.filter((job) => !job.feedback).length;

  return (
    <div className="cu-page">
      <Card title="Rate Our Service">
        <p className="text-muted cr-intro">
          You can review a service after its treatment is finished. Your review is checked by our team
          before it appears on our website. Only your first name and the first letter of your surname are shown.
        </p>
        <ErrorMessage message={error} />

        {loading ? (
          <LoadingSpinner text="Loading your services..." />
        ) : jobs.length === 0 ? (
          !error && <EmptyState message="Nothing to review yet. You can rate a service once its treatment is finished." />
        ) : (
          <>
            {waiting > 0 && (
              <p className="cr-waiting" role="status">
                {waiting} service{waiting === 1 ? " is" : "s are"} waiting for your review.
              </p>
            )}
            <ul className="cr-list">
              {jobs.map((job) => {
                const [code, label] = job.feedback ? STATUS[job.feedback.status] || ["pending", job.feedback.status] : [];
                return (
                  <li key={job.inspectionId} className="cr-job">
                    <div className="cr-head">
                      <div>
                        <h3 className="cr-title">{job.serviceName}</h3>
                        <p className="cr-meta text-muted">Treatment finished {formatDate(job.completedAt)}</p>
                      </div>
                      {job.feedback && <StatusBadge status={code} label={label} />}
                    </div>

                    {job.feedback ? (
                      // Already reviewed: show it (one review per service, it can't be changed)
                      <div className="cr-done">
                        <Stars value={job.feedback.rating} />
                        <span className="cr-score">{job.feedback.rating} / 5</span>
                        {job.feedback.comment ? (
                          <p className="cr-comment">{job.feedback.comment}</p>
                        ) : (
                          <p className="cr-comment text-muted">No comment, stars only.</p>
                        )}
                        <p className="cr-meta text-muted">Sent {formatDate(job.feedback.createdAt)}</p>
                      </div>
                    ) : (
                      <ReviewForm job={job} onSaved={reload} />
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

export default ServiceReviews;
