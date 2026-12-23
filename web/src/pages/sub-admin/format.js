// Owner: Sunera (Sub Admin). Small helpers to show database codes as readable text.

// Names for the fixed IDs in INTERIM_PLAN §3
const SERVICE_NAMES = {
  pest_control: "Pest Control",
  fumigation: "Fumigation",
  disinfection: "Disinfection",
  facility_maintenance: "Facility Maintenance",
  other: "Other",
};

const PEST_NAMES = {
  rats: "Rats",
  cockroaches: "Cockroaches",
  termites: "Termites",
  mosquitoes: "Mosquitoes",
  bedbugs: "Bed Bugs",
  other: "Other",
};

const CONTACT_METHODS = {
  phone: "Phone call",
  whatsapp: "WhatsApp",
  email: "Email",
};

// "pest_control" -> "Pest Control" (falls back to the code itself)
export function serviceName(id) {
  return SERVICE_NAMES[id] || id || "-";
}

// ["rats", "termites"] -> "Rats, Termites"
export function pestNames(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return "-";
  return ids.map((id) => PEST_NAMES[id] || id).join(", ");
}

// A request's service, with the customer's own words for "other":
// "Fumigation" or "Other: Bird netting"
export function serviceLabel(request) {
  if (request.serviceCategoryId === "other") {
    return `Other: ${request.otherServiceCategory || "-"}`;
  }
  return serviceName(request.serviceCategoryId);
}

// A request's pests, with the customer's own words for "other":
// "Rats, Other: Ants"
export function pestLabel(request) {
  const ids = request.pestCategoryIds;
  if (!Array.isArray(ids) || ids.length === 0) return "-";
  return ids
    .map((id) =>
      id === "other" ? `Other: ${request.otherPestType || "-"}` : PEST_NAMES[id] || id
    )
    .join(", ");
}

// "phone" -> "Phone call"
export function contactMethodName(method) {
  return CONTACT_METHODS[method] || method || "-";
}

// "medium" -> "Medium"
export function capitalize(text) {
  if (!text) return "-";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// "2026-12-12T04:30:00.000Z" -> "12 Dec 2026, 10:00" (Colombo time)
export function formatDateTime(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Colombo",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// "2026-12-16" (a plain day, no time) -> "16 Dec 2026"
export function formatDay(day) {
  if (!day) return "-";
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// The customer's preferred days: "16 Dec 2026 – 20 Dec 2026", or "-"
export function preferredDays(request) {
  const { preferredStartDate: start, preferredEndDate: end } = request;
  if (!start) return "-";
  if (!end || end === start) return formatDay(start);
  return `${formatDay(start)} – ${formatDay(end)}`;
}

// The customer's preferred time of day: "13:00 – 16:30", or "-"
export function preferredTimes(request) {
  const { preferredTimeFrom: from, preferredTimeTo: to } = request;
  if (!from) return "-";
  return to ? `${from} – ${to}` : from;
}

// A Date -> "2026-12-12T10:00", the format an <input type="datetime-local"> uses
export function toInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
// ---------- Quotations ----------

// 12500 -> "LKR 12,500.00"
export function formatMoney(value) {
  const number = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return `LKR ${number.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Money to 2 decimals, the same rule as the server (only for the preview)
export function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// "2026-12-22": today in Sri Lanka time, the same rule as the server
export function colomboToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

// Quotation status -> badge colour and words
export const QUOTATION_STATUS = {
  sent: ["pending", "Waiting for customer"],
  accepted: ["approved", "Accepted"],
  declined: ["rejected", "Declined"],
};
