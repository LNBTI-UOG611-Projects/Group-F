// Owner: Yasasmi (Main Admin). Company contact details (shown on the public home page).
// admin.routes.js connects it at /settings, so the paths are:
//   GET   /api/admin/settings/company     current saved details
//   PATCH /api/admin/settings/company     { hotline?, email?, address? }  change what was sent
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createSettingsService } from "../services/settings.service.js";

const router = Router();
const settings = createSettingsService(db);

function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Settings ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} the details`, data: null });
}

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/company", async (req, res) => {
  try {
    res.status(200).json({ success: true, message: "Details retrieved", data: await settings.getCompany() });
  } catch (error) {
    sendError(res, error, "load");
  }
});

router.patch("/company", async (req, res) => {
  try {
    const data = await settings.updateCompany(req.body, req.user.uid);
    res.status(200).json({ success: true, message: "Details saved", data });
  } catch (error) {
    sendError(res, error, "save");
  }
});

export default router;
