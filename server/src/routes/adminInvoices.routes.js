// Owner: Yasasmi (Main Admin). Invoices and payment records.
// admin.routes.js connects it at /invoices, so the paths are:
//   GET   /api/admin/invoices                          list (optional ?status=unpaid|partially_paid|paid|void|overdue)
//   GET   /api/admin/invoices/billable                 accepted quotations that have no invoice yet
//   GET   /api/admin/invoices/summary                  money totals (optional ?from=&to=)
//   GET   /api/admin/invoices/:inspectionId            one full invoice
//   POST  /api/admin/invoices/:inspectionId            create the invoice from the accepted quotation
//   POST  /api/admin/invoices/:inspectionId/payments   record a payment
//   PATCH /api/admin/invoices/:inspectionId/void       void an unpaid invoice (with a reason)
// Sub Admin gets the same service in its own routes (claude/invoices-payments.md).
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createInvoicesService } from "../services/invoices.service.js";
import { notifier } from "../services/notifier.js";

const router = Router();
const invoices = createInvoicesService(db, undefined, notifier);

router.use(verifyToken, authorizeRoles("main_admin"));

const send = (res, status, message, data) => res.status(status).json({ success: true, message, data });

// These fixed paths come before "/:inspectionId" so they are not read as an id.
router.get("/billable", async (req, res) => send(res, 200, "Billable jobs retrieved", await invoices.listBillable()));
router.get("/summary", async (req, res) =>
  send(res, 200, "Money summary retrieved", await invoices.financeSummary({ from: req.query.from, to: req.query.to }))
);
router.get("/", async (req, res) =>
  send(res, 200, "Invoices retrieved", await invoices.listInvoices({}, { status: req.query.status }))
);
router.get("/:inspectionId", async (req, res) =>
  send(res, 200, "Invoice retrieved", await invoices.getInvoice(req.params.inspectionId))
);
router.post("/:inspectionId", async (req, res) =>
  send(res, 201, "Invoice created", await invoices.createInvoice(req.params.inspectionId, req.body, req.user))
);
router.post("/:inspectionId/payments", async (req, res) =>
  send(res, 201, "Payment recorded", await invoices.recordPayment(req.params.inspectionId, req.body, req.user))
);
router.patch("/:inspectionId/void", async (req, res) =>
  send(res, 200, "Invoice voided", await invoices.voidInvoice(req.params.inspectionId, req.body, req.user))
);

export default router;
