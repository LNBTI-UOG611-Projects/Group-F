// Owner: Sasindi (Employee). SAMPLE data for the interim demo of the mobile app.
// The screens use this until the app is connected to our backend (after the interim).
// The fields have the same names as the real API (INTERIM_PLAN §3), so connecting later is easy.

export const sampleEmployee = {
  fullName: "Demo Employee",
  email: "employee@example.test",
  employeeCode: "EMP-001",
};

export const sampleInspections = [
  {
    id: "insp-1",
    status: "scheduled",
    scheduledAt: "Today, 10:00 AM",
    isToday: true,
    location: {
      name: "Test Home 2",
      addressLine1: "1 Test Road",
      city: "Galle",
      contactPerson: "Test Contact",
      contactNumber: "0000000000",
    },
    request: {
      service: "Pest Control",
      pests: "Rats, Cockroaches, Mosquitoes",
      priority: "high",
      description: "Rats, cockroaches and mosquitoes have been noticed around the house.",
    },
    atPremises: "Children, Pets",
    progressUpdates: [],
    findings: "",
    severity: "",
  },
  {
    id: "insp-2",
    status: "in_progress",
    scheduledAt: "Today, 8:30 AM",
    isToday: true,
    location: {
      name: "Example Office",
      addressLine1: "Fictional Test Address",
      city: "Colombo",
      contactPerson: "Demo Site Contact",
      contactNumber: "0000000000",
    },
    request: {
      service: "Fumigation",
      pests: "Rats, Bed Bugs",
      priority: "medium",
      description: "Bed bugs reported in the staff rest room.",
    },
    atPremises: "None of the listed groups",
    progressUpdates: [{ note: "Arrived on site, checking the kitchen", time: "8:41 AM" }],
    findings: "",
    severity: "",
  },
  {
    id: "insp-3",
    status: "completed",
    scheduledAt: "12 Dec, 10:01 AM",
    isToday: false,
    location: {
      name: "Test Home",
      addressLine1: "1 Test Road",
      city: "Colombo",
      contactPerson: "Test Contact",
      contactNumber: "0000000000",
    },
    request: {
      service: "Pest Control",
      pests: "Rats",
      priority: "medium",
      description: "Rats and ants have been noticed inside the house.",
    },
    atPremises: "Children",
    progressUpdates: [{ note: "Checked the kitchen and store room", time: "8:41 AM" }],
    findings: "Rat droppings found in the kitchen and store room",
    severity: "medium",
  },
];

export const sampleLeaveRequests = [
  { id: "leave-1", leaveCategory: "Annual leave", leaveType: "One day", dates: "30 Dec 2026", reason: "Family trip", status: "pending" },
  { id: "leave-2", leaveCategory: "Sick leave", leaveType: "One day", dates: "29 Dec 2026", reason: "Doctor appointment", status: "approved" },
  { id: "leave-3", leaveCategory: "Not specified", leaveType: "One day", dates: "18 Dec 2026", reason: "Postman test", status: "cancelled" },
];
