// Owner: Sunera (Sub Admin). Small helpers to show database codes as readable text.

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

// "pest_control" -> "Pest Control" (falls back to the code itself)
export function serviceName(id) {
  return SERVICE_NAMES[id] || id || "-";
}

// ["rats", "termites"] -> "Rats, Termites"
export function pestNames(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return "-";
  return ids.map((id) => PEST_NAMES[id] || id).join(", ");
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