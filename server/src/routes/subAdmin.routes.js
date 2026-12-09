// Owner: Sunera (Sub Admin). Mounted at /api/sub-admin in app.js.
// Only the owner adds routes to this file.
import { Router } from "express";
import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createSubAdminService } from "../services/subAdmin.service.js";

const router = Router();
const subAdmin = createSubAdminService(db);

// Every route below needs a valid login AND the sub_admin role
router.use(verifyToken, authorizeRoles("sub_admin"));

// Express 5 sends errors thrown in these async functions to the
// JSON error handler in app.js, so no try/catch is needed here.

// GET /api/sub-admin/service-requests   (optional ?status=pending)
router.get("/service-requests", async (req, res) => {
  const requests = await subAdmin.listServiceRequests(req.query.status);

  res.status(200).json({
    success: true,
    message: "Service requests retrieved",
    data: requests,
  });
});

// GET /api/sub-admin/service-requests/:id
router.get("/service-requests/:id", async (req, res) => {
  const request = await subAdmin.getServiceRequest(req.params.id);

  res.status(200).json({
    success: true,
    message: "Service request retrieved",
    data: request,
  });
});

// GET /api/sub-admin/employees
router.get("/employees", async (req, res) => {
  const employees = await subAdmin.listActiveEmployees();

  res.status(200).json({
    success: true,
    message: "Active employees retrieved",
    data: employees,
  });
});

// POST /api/sub-admin/inspections
// Body: { "requestId": "...", "employeeId": "...", "scheduledAt": "2026-12-12T09:30:00+05:30" }
router.post("/inspections", async (req, res) => {
  const inspection = await subAdmin.scheduleInspection(
    req.body || {},
    req.user.uid
  );

  res.status(201).json({
    success: true,
    message: "Inspection scheduled",
    data: inspection,
  });
});

// GET /api/sub-admin/inspections   (optional ?status=scheduled)
router.get("/inspections", async (req, res) => {
  const inspections = await subAdmin.listInspections(req.query.status);

  res.status(200).json({
    success: true,
    message: "Inspections retrieved",
    data: inspections,
  });
});

// PATCH /api/sub-admin/inspections/:id/cancel
router.patch("/inspections/:id/cancel", async (req, res) => {
  const inspection = await subAdmin.cancelInspection(req.params.id);

  res.status(200).json({
    success: true,
    message: "Inspection cancelled",
    data: inspection,
  });
});

export default router;