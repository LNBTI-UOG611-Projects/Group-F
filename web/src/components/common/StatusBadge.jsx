import "./common.css";

// Which colour each status code uses (codes come from INTERIM_PLAN §3)
const TONES = {
  active: "success",
  approved: "success",
  completed: "success",
  inspection_completed: "success",
  scheduled: "info",
  in_progress: "info",
  inspection_scheduled: "info",
  pending: "warning",
  pending_review: "warning",
  low_stock: "warning",
  cancelled: "danger",
  rejected: "danger",
  archived: "neutral",
  // invoices
  paid: "success",
  partially_paid: "info",
  unpaid: "warning",
  overdue: "danger",
  void: "neutral",
};

// "inspection_scheduled" -> "Inspection scheduled"
function toLabel(status) {
  const text = String(status || "").replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Coloured pill for a status code. Example: <StatusBadge status="pending" />
function StatusBadge({ status, label }) {
  const tone = TONES[status] || "neutral";
  return <span className={`badge badge-${tone}`}>{label || toLabel(status)}</span>;
}

export default StatusBadge;
