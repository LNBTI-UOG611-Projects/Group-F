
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
