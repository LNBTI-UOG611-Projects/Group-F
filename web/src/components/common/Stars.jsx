// Owner: Yasasmi. Shows a rating as stars (used by customer reviews).
// <Stars value={4} />   <Stars value={4.3} />  (4.3 is shown as 4 stars; the text says 4.3)
import "./Stars.css";

function Stars({ value, className = "" }) {
  const filled = Math.round(Number(value) || 0);
  return (
    <span className={`stars ${className}`.trim()} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= filled ? "star star-on" : "star"} aria-hidden="true">★</span>
      ))}
    </span>
  );
}

export default Stars;
