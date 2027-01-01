// Owner: Yasasmi. Small helpers shared by the privacy pages.
export const requestLabel = (type) => ({ copy: "Copy of my data", correction: "Correction", deletion: "Delete my account" }[type] || type);

// "2026-12-30" or "2026-12-30T06:00:00.000Z" -> "30 Dec 2026" (Sri Lanka time)
export function formatDay(value) {
  if (!value) return "-";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+05:30`) : new Date(value);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" });
}
