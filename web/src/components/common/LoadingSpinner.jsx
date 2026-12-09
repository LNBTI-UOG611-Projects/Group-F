import "./common.css";

// Loading state: show this while data is being fetched.
function LoadingSpinner({ text = "Loading..." }) {
  return (
    <div className="state" role="status">
      <div className="spinner" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

export default LoadingSpinner;
