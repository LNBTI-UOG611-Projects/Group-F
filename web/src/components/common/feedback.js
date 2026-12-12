// Hooks for our own pop-ups (instead of the browser's window.confirm / alert).
// FeedbackProvider (in App.jsx) shows them; any page can use these hooks.
//
//   const confirm = useConfirm();
//   const ok = await confirm({
//     title: "Archive category?",
//     message: '"Rats" will no longer be shown to customers.',
//     confirmLabel: "Archive",
//     tone: "danger",            // "danger" (red button) or "primary" (burgundy)
//   });
//   if (!ok) return;            // user pressed Cancel, Esc, or clicked outside
//
//   const toast = useToast();
//   toast.success("Category archived");
//   toast.error("Could not archive the category");
//   toast.info("Nothing changed");
import { createContext, useContext } from "react";

export const FeedbackContext = createContext(null);

function useFeedback() {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error("useConfirm/useToast must be used inside FeedbackProvider");
  return value;
}

export function useConfirm() {
  return useFeedback().confirm;
}

export function useToast() {
  return useFeedback().toast;
}
