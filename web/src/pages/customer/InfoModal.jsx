// Owner: Dulni (Customer). A simple pop-up message with an OK button.
// Usage: <InfoModal title="..." message="..." onClose={() => ...} />
import { useEffect, useRef } from "react";
import Button from "../../components/common/Button";
import "./customer.css";

function InfoModal({ title, message, onClose }) {
  const okButtonRef = useRef(null);

  // Put the keyboard focus on OK, and close with the Escape key
  useEffect(() => {
    okButtonRef.current?.focus();
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="cu-modal-backdrop" onClick={onClose}>
      {/* stopPropagation: a click inside the box must not close it */}
      <div
        className="cu-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cu-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="cu-modal-title" className="cu-modal-title">{title}</h2>
        <p className="cu-modal-message">{message}</p>
        <div className="cu-form-actions">
          <Button ref={okButtonRef} onClick={onClose}>OK</Button>
        </div>
      </div>
    </div>
  );
}

export default InfoModal;
