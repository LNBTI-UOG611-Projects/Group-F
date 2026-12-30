// Owner: Yasasmi (Main Admin). Privacy requests from customers and staff.
// admin.routes.js connects it at /privacy-requests, so the paths are:
//   GET   /api/admin/privacy-requests?status=open|completed|rejected   all parameters optional
//   PATCH /api/admin/privacy-requests/:id     body { status: "completed" | "rejected", response }
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { notifier } from "../services/notifier.js";
import { createPrivacyService } from "../services/privacy.service.js";

const router = Router();
const privacy = createPrivacyService(db, { notifier });

router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  const data = await privacy.listAll({ status: req.query.status });
  res.status(200).json({ success: true, message: "Privacy requests retrieved", data });
});

router.patch("/:id", async (req, res) => {
  const data = await privacy.decide(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, message: "Privacy request answered", data });
});

export default router;
