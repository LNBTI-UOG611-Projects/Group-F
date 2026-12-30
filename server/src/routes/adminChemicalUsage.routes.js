// Owner: Yasasmi (Main Admin). Chemical usage report (read only).
// admin.routes.js connects it at /chemical-usage, so the path is:
//   GET /api/admin/chemical-usage?from=2026-12-01&to=2026-12-31     (both dates optional)
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createChemicalUsageService } from "../services/chemicalUsage.service.js";

const router = Router();
const usage = createChemicalUsageService(db);

router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  const data = await usage.getUsage({ from: req.query.from, to: req.query.to });
  res.status(200).json({ success: true, message: "Chemical usage retrieved", data });
});

export default router;
