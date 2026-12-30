// Owner: Yasasmi (Main Admin). The audit log (read only).
// admin.routes.js connects it at /audit-log, so the path is:
//   GET /api/admin/audit-log?from=&to=&role=&q=&limit=      all parameters are optional
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createAuditLogService } from "../services/auditLog.service.js";

const router = Router();
const auditLog = createAuditLogService(db);

router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  const { from, to, role, q, limit } = req.query;
  const data = await auditLog.listEntries({ from, to, role, q, limit });
  res.status(200).json({ success: true, message: "Audit log retrieved", data });
});

export default router;
