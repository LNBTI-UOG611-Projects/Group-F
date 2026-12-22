// Owner: Yasasmi (Main Admin). Management report (read only).
// admin.routes.js connects it at /reports, so the path is:
//   GET /api/admin/reports?from=2026-12-01&to=2026-12-31     (both dates optional)
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createReportsService } from "../services/reports.service.js";

const router = Router();
const reports = createReportsService(db);

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  try {
    const data = await reports.getReport({ from: req.query.from, to: req.query.to });
    res.status(200).json({ success: true, message: "Report generated", data });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message, data: null });
    console.error("Report error:", error);
    res.status(500).json({ success: false, message: "Failed to generate report", data: null });
  }
});

export default router;
