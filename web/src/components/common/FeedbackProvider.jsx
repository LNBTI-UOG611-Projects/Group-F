import { useCallback, useMemo, useRef, useState } from "react";
import { FeedbackContext } from "./feedback";
import ConfirmDialog from "./ConfirmDialog";
import "./common.css";

const TOAST_TIME = 4000; // ms a message stays on screen

// Shows our confirmation dialog and toast messages for the whole app.
// App.jsx wraps every page in it; pages use useConfirm() and useToast() from feedback.js.
function FeedbackProvider({ children }) {
  const [dialog, setDialog] = useState(null); // { options, resolve } while a dialog is open
  const [toasts, setToasts] = useState([]);   // [{ id, type, message }]
  const nextId = useRef(1);

  // confirm() returns a Promise that resolves to true (confirm) or false (cancel)
  const confirm = useCallback(
    (options) => new Promise((resolve) => setDialog({ options, resolve })),
    []
  );

  const closeDialog = useCallback(
    (answer) => {
      dialog?.resolve(answer);
      setDialog(null);
    },
    [dialog]
  );

  const removeToast = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback(
    (type, message) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { id, type, message }]); // at most 3 on screen
      setTimeout(() => removeToast(id), TOAST_TIME);
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (message) => show("success", message),
      error: (message) => show("error", message),
      info: (message) => show("info", message),
    }),
    [show]
  );

  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {dialog && (
        <ConfirmDialog
          {...dialog.options}
          onConfirm={() => closeDialog(true)}
          onCancel={() => closeDialog(false)}
        />
      )}

      <div className="toast-area" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`} role={t.type === "error" ? "alert" : "status"}>
            <span>{t.message}</span>
            <button type="button" className="toast-close" onClick={() => removeToast(t.id)} aria-label="Close message">
              ×
            </button>
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}

export default FeedbackProvider;
