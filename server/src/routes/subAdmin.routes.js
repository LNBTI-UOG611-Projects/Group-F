// Owner: Sunera (Sub Admin). Mounted at /api/sub-admin in app.js.
// Only the owner adds routes to this file.
import { Router } from "express";
import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createSubAdminService } from "../services/subAdmin.service.js";
import { createQuotationsService } from "../services/quotations.service.js";

const router = Router();
const subAdmin = createSubAdminService(db);
const quotations = createQuotationsService(db);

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

// ---------- Added on 12 Dec ----------

// GET /api/sub-admin/service-requests/:id/photos   (the customer's photos)
router.get("/service-requests/:id/photos", async (req, res) => {
  const photos = await subAdmin.listRequestPhotos(req.params.id);

  res.status(200).json({
    success: true,
    message: "Photos retrieved",
    data: photos,
  });
});

// PATCH /api/sub-admin/service-requests/:id/cancel   (customer asked by phone)
router.patch("/service-requests/:id/cancel", async (req, res) => {
  const request = await subAdmin.cancelServiceRequest(req.params.id, req.user.uid);

  res.status(200).json({
    success: true,
    message: "Service request cancelled",
    data: request,
  });
});

// PATCH /api/sub-admin/inspections/:id
// Body: { "employeeId": "...", "scheduledAt": "..." } (one or both)
router.patch("/inspections/:id", async (req, res) => {
  const inspection = await subAdmin.updateInspection(req.params.id, req.body || {});

  res.status(200).json({
    success: true,
    message: "Inspection updated",
    data: inspection,
  });
});

// GET /api/sub-admin/inspections/:id/treatment-plan   (data is null if there is no plan yet)
router.get("/inspections/:id/treatment-plan", async (req, res) => {
  const plan = await subAdmin.getTreatmentPlan(req.params.id);

  res.status(200).json({
    success: true,
    message: plan ? "Treatment plan retrieved" : "No treatment plan yet",
    data: plan,
  });
});

// POST /api/sub-admin/inspections/:id/treatment-plan
// Body: { "itemIds": ["chemicalId"], "precautionSummary": "..." }  (creates or changes the plan)
router.post("/inspections/:id/treatment-plan", async (req, res) => {
  const plan = await subAdmin.saveTreatmentPlan(req.params.id, req.body || {}, req.user.uid);

  res.status(200).json({
    success: true,
    message: plan.version === 1 ? "Treatment plan sent to the customer" : "Treatment plan updated",
    data: plan,
  });
});

// ---------- Quotations (claude/quotations.md) ----------

// GET /api/sub-admin/quotations   (optional ?status=sent|accepted|declined)
router.get("/quotations", async (req, res) => {
  const list = await quotations.listQuotations(req.query.status);

  res.status(200).json({
    success: true,
    message: "Quotations retrieved",
    data: list,
  });
});

// GET /api/sub-admin/inspections/:id/quotation   (data is null if there is none yet)
router.get("/inspections/:id/quotation", async (req, res) => {
  const quotation = await quotations.getQuotation(req.params.id);

  res.status(200).json({
    success: true,
    message: quotation ? "Quotation retrieved" : "No quotation yet",
    data: quotation,
  });
});

// POST /api/sub-admin/inspections/:id/quotation   (creates or changes the quotation)
// Body: { "lines": [{ "description", "quantity", "unit", "unitPrice" }],
//         "discount": 0, "taxRate": 0, "validUntil": "2027-01-31", "notes": "" }
router.post("/inspections/:id/quotation", async (req, res) => {
  const quotation = await quotations.saveQuotation(req.params.id, req.body || {}, req.user.uid);

  res.status(200).json({
    success: true,
    message: quotation.version === 1 ? "Quotation sent to the customer" : "Quotation updated",
    data: quotation,
  });
});

export default router;