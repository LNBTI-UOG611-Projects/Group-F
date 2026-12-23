// Owner: Yasasmi (Main Admin). Service reports (read only).
// admin.routes.js connects it at /service-reports, so the paths are:
//   GET /api/admin/service-reports                    finished jobs, newest first
//   GET /api/admin/service-reports/:inspectionId      one full report
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createServiceReportService } from "../services/serviceReport.service.js";

const router = Router();
const reports = createServiceReportService(db);

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  const data = await reports.listReports();
  res.status(200).json({ success: true, message: "Service reports retrieved", data });
});

router.get("/:inspectionId", async (req, res) => {
  const data = await reports.getReport(req.params.inspectionId);
  res.status(200).json({ success: true, message: "Service report retrieved", data });
});

export default router;
