
// "Other" lets the customer type a service or pest that is not in the list.
export const OTHER_ID = "other";

export const serviceCategories = [
  { id: "pest_control", name: "Pest Control" },
  { id: "fumigation", name: "Fumigation" },
  { id: "disinfection", name: "Disinfection" },
  { id: "facility_maintenance", name: "Facility Maintenance" },
  { id: OTHER_ID, name: "Other" },
];

export const pestCategories = [
  { id: "rats", name: "Rats" },
  { id: "cockroaches", name: "Cockroaches" },
  { id: "termites", name: "Subterranean Termites" },
  { id: "mosquitoes", name: "Mosquitoes" },
  { id: "bedbugs", name: "Bed Bugs" },
  { id: OTHER_ID, name: "Other" },
];

export const priorityOptions = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export const statusLabels = {
  pending: "Pending",
  inspection_scheduled: "Inspection scheduled",
  inspection_completed: "Inspection completed",
  cancelled: "Cancelled",
};

export function getNameById(list, id) {
  const found = list.find((item) => item.id === id);
  return found ? found.name : id;
}

export function getPriorityLabel(value) {
  const found = priorityOptions.find(
    (option) => option.value === value
  );
  return found ? found.label : value;
}

export function getStatusLabel(status) {
  return statusLabels[status] || status;
}

// Turns an ISO date from the server into local text, e.g. "10/12/2026, 2:15 PM".
export function formatDateTime(isoText) {
  return isoText ? new Date(isoText).toLocaleString() : "-";
}

// Service name for a request, e.g. "Fumigation" or "Other: Bird netting".
export function getServiceLabel(request) {
  if (request.serviceCategoryId === OTHER_ID) {
    return `Other: ${request.otherServiceCategory || "-"}`;
  }
  return getNameById(serviceCategories, request.serviceCategoryId);
}

// Pest names for a request, e.g. "Rats, Other: Ants".
export function getPestLabels(request) {
  return (request.pestCategoryIds || [])
    .map((pestId) =>
      pestId === OTHER_ID
        ? `Other: ${request.otherPestType || "-"}`
        : getNameById(pestCategories, pestId)
    )
    .join(", ");
}

// Only "pending" requests can be edited or cancelled by the customer.
export function canChangeRequest(request) {
  return request.status === "pending";
}

// Pop-up text when a scheduled request can't be changed (same rule as the server).
export const LOCKED_TITLE = "This request can't be changed";
export const LOCKED_MESSAGE =
  "This request has already been scheduled, so it can't be edited or cancelled. " +
  "If you urgently need to cancel it, please contact PCI Colombo directly.";

// Today's date as "YYYY-MM-DD" on this computer, for the date picker's "min"
// (so past dates are greyed out). The server checks this again.
export function todayText() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// "2026-12-16" -> "16 Dec 2026"
function formatDay(ymd) {
  const [year, month, day] = ymd.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// "13:00" -> "1:00 PM"
function formatClock(hhmm) {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

// Preferred dates for the table, kept short:
// "12 Dec 2026", "12–13 Dec 2026", "30 Dec 2026 – 2 Jan 2027"
export function formatDateRange(request) {
  if (!request.preferredStartDate) return "-";
  const start = formatDay(request.preferredStartDate);
  if (request.preferredStartDate === request.preferredEndDate) return start;

  const end = formatDay(request.preferredEndDate);
  const [startDay, startMonth, startYear] = start.split(" ");
  const [endDay, endMonth, endYear] = end.split(" ");
  if (startMonth === endMonth && startYear === endYear) {
    return `${startDay}–${endDay} ${endMonth} ${endYear}`; // same month
  }
  return `${start} – ${end}`;
}

// Preferred time for the table, e.g. "1:00 PM – 4:30 PM"
export function formatTimeRange(request) {
  if (!request.preferredTimeFrom) return "";
  return `${formatClock(request.preferredTimeFrom)} – ${formatClock(request.preferredTimeTo)}`;
}

// Tabs on the Service Requests page and which statuses each one shows
export const REQUEST_TABS = [
  { id: "new", label: "New request" },
  { id: "active", label: "Active", statuses: ["pending", "inspection_scheduled", "in_progress"] },
  { id: "completed", label: "Completed", statuses: ["inspection_completed", "completed"] },
  { id: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
];

// Search helper: true when every word typed in the search box appears
// somewhere in the given texts (upper/lower case doesn't matter).
// e.g. matchesSearch("rats kandy", ["Fumigation", "Rats, Bed Bugs", "Kandy home"]) -> true
export function matchesSearch(query, texts) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = texts.filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => haystack.includes(word));
}
