// Owner: Yasasmi. "What our customers say" section of the public home page (supervisor request).
// Shows only reviews the Main Admin has published, with the customer's first name and the
// first letter of their last name. GET /api/feedback/public needs no login.
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import Stars from "../../components/common/Stars";
import "./HomeReviews.css";

// "2026-12-12T10:00:00.000Z" -> "Dec 2026"
function formatMonth(iso) {
  return iso ? new Date(iso).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "";
}

function HomeReviews() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"

  useEffect(() => {
    api.get("/api/feedback/public")
      .then((result) => { setData(result); setStatus("ready"); })
      .catch(() => setStatus("error"));
  }, []);

  return (
    <section className="home-reviews" id="reviews" aria-labelledby="reviews-title">
      <div className="home-wrap">
        <h2 id="reviews-title">What our customers say</h2>

        {status === "loading" && <p className="home-reviews-note">Loading reviews...</p>}
        {status === "error" && <p className="home-reviews-note">Reviews can't be loaded right now.</p>}

        {status === "ready" && data.summary.count === 0 && (
          <p className="home-reviews-note">
            Reviews from our customers will appear here after their treatments are finished.
          </p>
        )}

        {status === "ready" && data.summary.count > 0 && (
          <>
            <p className="home-reviews-summary">
              <span className="home-reviews-average">{data.summary.average.toFixed(1)}</span>
              <Stars value={data.summary.average} className="home-reviews-stars" />
              <span className="home-reviews-count">
                from {data.summary.count} customer review{data.summary.count === 1 ? "" : "s"}
              </span>
            </p>

            <ul className="home-review-list">
              {data.items.map((review, index) => (
                <li key={index} className="home-review">
                  <Stars value={review.rating} />
                  {review.comment && <p className="home-review-text">{review.comment}</p>}
                  <p className="home-review-by">
                    <strong>{review.customerName}</strong>
                    <span>{review.serviceName}{review.date ? `, ${formatMonth(review.date)}` : ""}</span>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

export default HomeReviews;
