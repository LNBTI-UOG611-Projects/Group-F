import "./common.css";

// White box with rounded corners and a soft shadow.
// title and actions (e.g. an "Add" button) are optional.
function Card({ title, actions, className = "", children }) {
  return (
    <section className={`card ${className}`.trim()}>
      {(title || actions) && (
        <div className="card-header">
          {title && <h2 className="card-title">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export default Card;
