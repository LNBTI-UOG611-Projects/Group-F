import { useEffect, useRef } from "react";
import Button from "./Button";
import "./common.css";

// A confirmation box in our design (used by FeedbackProvider).
// Esc or a click on the dark background = Cancel.
function ConfirmDialog({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "primary", onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    // Dangerous actions start on "Cancel", so Enter can't do harm by accident
    (tone === "danger" ? cancelRef : confirmRef).current?.focus();

    const onKey = (event) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tone, onCancel]);

  return (
    <div className="dialog-overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div
        className={`dialog dialog-${tone}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-message"
      >
        <h2 id="dialog-title" className="dialog-title">{title}</h2>
        {message && <p id="dialog-message" className="dialog-message">{message}</p>}
        <div className="dialog-actions">
          <Button ref={cancelRef} variant="secondary" onClick={onCancel}>{cancelLabel}</Button>
          <Button ref={confirmRef} variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
