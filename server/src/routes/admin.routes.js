// Owner: Yasasmi (Main Admin). Mounted at /api/admin in app.js.
// Only the owner adds routes to this file.
import { Router } from "express";

import inventoryRouter from "./inventory.routes.js";
import { pestCategoriesRouter, serviceCategoriesRouter } from "./adminCategories.routes.js";
import dashboardRouter from "./adminDashboard.routes.js";
import leaveRequestsRouter from "./adminLeave.routes.js";
import usersRouter from "./adminUsers.routes.js";
import documentsRouter from "./adminDocuments.routes.js";
import feedbackRouter from "./adminFeedback.routes.js";
import reportsRouter from "./adminReports.routes.js";
import settingsRouter from "./adminSettings.routes.js";
import serviceReportsRouter from "./adminServiceReports.routes.js";
import invoicesRouter from "./adminInvoices.routes.js";
import auditLogRouter from "./adminAuditLog.routes.js";
import chemicalUsageRouter from "./adminChemicalUsage.routes.js";
import privacyRequestsRouter from "./adminPrivacy.routes.js";

const router = Router();

// Each router below checks the login and the main_admin role itself.
router.use("/inventory", inventoryRouter);                    // /api/admin/inventory
router.use("/pest-categories", pestCategoriesRouter);         // /api/admin/pest-categories
router.use("/service-categories", serviceCategoriesRouter);   // /api/admin/service-categories
router.use("/dashboard", dashboardRouter);                    // /api/admin/dashboard
router.use("/leave-requests", leaveRequestsRouter);           // /api/admin/leave-requests
router.use("/users", usersRouter);                            // /api/admin/users
router.use("/compliance-documents", documentsRouter);         // /api/admin/compliance-documents
router.use("/feedback", feedbackRouter);                      // /api/admin/feedback
router.use("/reports", reportsRouter);                        // /api/admin/reports
router.use("/settings", settingsRouter);                      // /api/admin/settings
router.use("/service-reports", serviceReportsRouter);         // /api/admin/service-reports
router.use("/invoices", invoicesRouter);                      // /api/admin/invoices
router.use("/audit-log", auditLogRouter);                     // /api/admin/audit-log
router.use("/chemical-usage", chemicalUsageRouter);           // /api/admin/chemical-usage
router.use("/privacy-requests", privacyRequestsRouter);       // /api/admin/privacy-requests

export default router;
