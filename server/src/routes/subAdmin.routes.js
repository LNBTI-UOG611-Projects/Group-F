// Owner: Sunera (Sub Admin). Mounted at /api/sub-admin in app.js.
// Only the owner adds routes to this file.
import { Router } from "express";
import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createSubAdminService } from "../services/subAdmin.service.js";
import { createQuotationsService } from "../services/quotations.service.js";
import { createInvoicesService } from "../services/invoices.service.js";
import { createServiceReportService } from "../services/serviceReport.service.js";
import { notifier } from "../services/notifier.js";

const router = Router();
const subAdmin = createSubAdminService(db);
const quotations = createQuotationsService(db);
// The notifier tells the customer about a new invoice and about each payment
const invoices = createInvoicesService(db, undefined, notifier);
const serviceReports = createServiceReportService(db);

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

// ---------- Invoices and payments (claude/invoices-payments.md) ----------
// The Sub Admin can list, view, create and record payments.
// Only the Main Admin can void an invoice, so there is no void route here.

// GET /api/sub-admin/invoices/billable   (accepted quotations with no invoice yet)
// This fixed path comes before "/invoices/:inspectionId", or "billable" would be read as an id.
router.get("/invoices/billable", async (req, res) => {
  const jobs = await invoices.listBillable();

  res.status(200).json({
    success: true,
    message: "Billable jobs retrieved",
    data: jobs,
  });
});

// GET /api/sub-admin/invoices   (optional ?status=unpaid|partially_paid|overdue|paid|void)
router.get("/invoices", async (req, res) => {
  const list = await invoices.listInvoices({}, { status: req.query.status });

  res.status(200).json({
    success: true,
    message: "Invoices retrieved",
    data: list,
  });
});

// GET /api/sub-admin/invoices/:inspectionId   (one full invoice)
router.get("/invoices/:inspectionId", async (req, res) => {
  const invoice = await invoices.getInvoice(req.params.inspectionId, {});

  res.status(200).json({
    success: true,
    message: "Invoice retrieved",
    data: invoice,
  });
});

// POST /api/sub-admin/invoices/:inspectionId   (copies the accepted quotation)
// Body: { "dueDate": "2027-01-31", "notes": "" } (both optional)
router.post("/invoices/:inspectionId", async (req, res) => {
  const invoice = await invoices.createInvoice(req.params.inspectionId, req.body || {}, req.user);

  res.status(201).json({
    success: true,
    message: "Invoice created",
    data: invoice,
  });
});

// POST /api/sub-admin/invoices/:inspectionId/payments
// Body: { "amount": 5000, "method": "cash", "paidOn": "2027-01-02", "reference": "" }
router.post("/invoices/:inspectionId/payments", async (req, res) => {
  const invoice = await invoices.recordPayment(req.params.inspectionId, req.body || {}, req.user);

  res.status(201).json({
    success: true,
    message: "Payment recorded",
    data: invoice,
  });
});

// ---------- Service reports (claude/service-report.md) ----------
// Read only: a report is built from records that already exist, nothing is saved.
// The empty scope {} means "all jobs" (a customer or an employee would only get their own).

// GET /api/sub-admin/service-reports   (finished treatments, newest first)
router.get("/service-reports", async (req, res) => {
  const list = await serviceReports.listReports({});

  res.status(200).json({
    success: true,
    message: "Service reports retrieved",
    data: list,
  });
});

// GET /api/sub-admin/service-reports/:inspectionId   (404 until the treatment is finished)
router.get("/service-reports/:inspectionId", async (req, res) => {
  const report = await serviceReports.getReport(req.params.inspectionId, {});

  res.status(200).json({
    success: true,
    message: "Service report retrieved",
    data: report,
  });
});

export default router;