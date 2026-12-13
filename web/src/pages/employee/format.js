// Owner: Sasindi (Employee). Small helpers to show database codes as readable text.

// Names for the fixed IDs in INTERIM_PLAN §3
const SERVICE_NAMES = {
  pest_control: "Pest Control",
  fumigation: "Fumigation",
  disinfection: "Disinfection",
  facility_maintenance: "Facility Maintenance",
};

const PEST_NAMES = {
  rats: "Rats",
  cockroaches: "Cockroaches",
  termites: "Termites",
  mosquitoes: "Mosquitoes",
  bedbugs: "Bed Bugs",
};

// Kind of leave (leaveCategory)
const LEAVE_CATEGORY_NAMES = {
  annual: "Annual leave",
  sick: "Sick leave",
  casual: "Casual leave",
  other: "Other",
};

// How long the leave is (leaveType)
const LEAVE_TYPE_NAMES = {
  one_day: "One day",
  half_day: "Half day",
  multiple_days: "Multiple days",
};

// A category the Main Admin added later has no name above, so we make one from its ID:
// "white_ants" -> "White ants" (IDs are made from the name, e.g. "White Ants" -> "white_ants")
function nameFromId(id) {
  const words = String(id).replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// "pest_control" -> "Pest Control"
export function serviceName(id) {
  if (!id) return "-";
  return SERVICE_NAMES[id] || nameFromId(id);
}

// ["rats", "termites"] -> "Rats, Termites"
export function pestNames(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return "-";
  return ids.map((id) => PEST_NAMES[id] || nameFromId(id)).join(", ");
}

// "sick" -> "Sick leave". Older requests have no category: "Not specified".
export function leaveCategoryName(code) {
  return LEAVE_CATEGORY_NAMES[code] || "Not specified";
}

// "one_day" -> "One day"
export function leaveTypeName(code) {
  return LEAVE_TYPE_NAMES[code] || code || "-";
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

// "2026-12-18" -> "18 Dec 2026"
export function formatDate(text) {
  if (!text) return "-";
  const [year, month, day] = text.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    dateStyle: "medium",
  });
}

// Today's date in Colombo as "YYYY-MM-DD" (the format a date picker uses)
export function todayInColombo() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}