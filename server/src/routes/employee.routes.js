// Owner: Sasindi (Employee). Mounted at /api/employee in app.js.
// Only the owner adds routes to this file.
import { Router } from "express";

import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import {
  getMyInspections,
  getMyInspection,
  startInspection,
  addInspectionUpdate,
  completeInspection,
  completeTreatment,
  getMyLeaveRequests,
  createLeaveRequest,
  cancelLeaveRequest,
} from "../services/employee.service.js";

const router = Router();

// Every Employee route needs a valid login (verifyToken)
// and the employee role (authorizeRoles).
router.use(verifyToken, authorizeRoles("employee"));

// "My" employee ID always comes from the login token (req.user),
// never from the browser, so nobody can read another employee's data.
function myEmployeeId(req) {
  if (!req.user.employeeId) {
    const error = new Error("This account is not linked to an employee profile");
    error.status = 403;
    throw error;
  }
  return req.user.employeeId;
}

// Note: Express 5 sends any error thrown inside these handlers to the
// error handler in app.js, which replies { success: false, message, data: null }.

// ---------- Inspections ----------

// GET /api/employee/inspections
router.get("/inspections", async (req, res) => {
  const data = await getMyInspections(myEmployeeId(req));
  res.status(200).json({ success: true, message: "Inspections retrieved", data });
});

// GET /api/employee/inspections/:id
router.get("/inspections/:id", async (req, res) => {
  const data = await getMyInspection(myEmployeeId(req), req.params.id);
  res.status(200).json({ success: true, message: "Inspection retrieved", data });
});

// PATCH /api/employee/inspections/:id/start
router.patch("/inspections/:id/start", async (req, res) => {
  const data = await startInspection(myEmployeeId(req), req.params.id);
  res.status(200).json({ success: true, message: "Inspection started", data });
});

// POST /api/employee/inspections/:id/updates   body: { note }
router.post("/inspections/:id/updates", async (req, res) => {
  const data = await addInspectionUpdate(myEmployeeId(req), req.params.id, req.body);
  res.status(201).json({ success: true, message: "Update added", data });
});

// PATCH /api/employee/inspections/:id/complete   body: { findings, severity }
router.patch("/inspections/:id/complete", async (req, res) => {
  const data = await completeInspection(myEmployeeId(req), req.params.id, req.body);
  res.status(200).json({ success: true, message: "Inspection completed", data });
});

// PATCH /api/employee/inspections/:id/treatment/complete
// body: { checks: { explainedToCustomer: true, peoplePetsAway: true, ... } }
router.patch("/inspections/:id/treatment/complete", async (req, res) => {
  const data = await completeTreatment(myEmployeeId(req), req.params.id, req.body);
  res.status(200).json({ success: true, message: "Treatment marked as done", data });
});

// ---------- Leave requests ----------

// GET /api/employee/leave-requests
router.get("/leave-requests", async (req, res) => {
  const data = await getMyLeaveRequests(myEmployeeId(req));
  res.status(200).json({ success: true, message: "Leave requests retrieved", data });
});

// POST /api/employee/leave-requests   body: { leaveCategory, leaveType, startDate, endDate, reason }
router.post("/leave-requests", async (req, res) => {
  const data = await createLeaveRequest(myEmployeeId(req), req.body);
  res.status(201).json({ success: true, message: "Leave request submitted", data });
});

// PATCH /api/employee/leave-requests/:id/cancel
router.patch("/leave-requests/:id/cancel", async (req, res) => {
  const data = await cancelLeaveRequest(myEmployeeId(req), req.params.id);
  res.status(200).json({ success: true, message: "Leave request cancelled", data });
});

export default router;