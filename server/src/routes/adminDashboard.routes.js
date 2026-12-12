// Owner: Yasasmi (Main Admin).
// GET /api/admin/dashboard : counts for the Main Admin home page (§4).
// admin.routes.js connects it with: router.use("/dashboard", dashboardRouter);
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createAdminService } from "../services/admin.service.js";

const router = Router();
const admin = createAdminService(db);

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  try {
    const data = await admin.getDashboard();
    res.status(200).json({ success: true, message: "Dashboard loaded", data });
  } catch (error) {
    console.error("Dashboard error:", error);
    res.status(500).json({ success: false, message: "Failed to load dashboard", data: null });
  }
});

export default router;
