// Owner: Yasasmi. Company contact details.
// app.js connects it at /api/settings, so the path is:
//   GET /api/settings/public    (no login) { hotline, email, address }, each null if never saved
// The Main Admin changes them with /api/admin/settings/company (adminSettings.routes.js).
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { createSettingsService } from "../services/settings.service.js";

const router = Router();
const settings = createSettingsService(db);

const publicLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests. Please wait a minute and try again.",
});

router.get("/public", publicLimit, async (req, res) => {
  try {
    const { hotline, email, address } = await settings.getCompany();
    res.status(200).json({ success: true, message: "Contact details retrieved", data: { hotline, email, address } });
  } catch (error) {
    console.error("Settings load error:", error);
    res.status(500).json({ success: false, message: "Could not load the contact details", data: null });
  }
});

export default router;
