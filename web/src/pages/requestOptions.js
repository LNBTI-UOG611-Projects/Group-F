
export const serviceCategories = [
  { id: "pest_control", name: "Pest Control" },
  { id: "fumigation", name: "Fumigation" },
  { id: "disinfection", name: "Disinfection" },
  { id: "facility_maintenance", name: "Facility Maintenance" },
];

export const pestCategories = [
  { id: "rats", name: "Rats" },
  { id: "cockroaches", name: "Cockroaches" },
  { id: "termites", name: "Subterranean Termites" },
  { id: "mosquitoes", name: "Mosquitoes" },
  { id: "bedbugs", name: "Bed Bugs" },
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
