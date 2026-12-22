// Owner: Yasasmi. Customer reviews: the public list for the home page, and the
// customer's own reviews. Connected in app.js at /api/feedback, so the paths are:
//   GET  /api/feedback/public   (no login) published reviews + { count, average }
//   GET  /api/feedback/mine     (customer)  my finished jobs, each with my review or null
//   POST /api/feedback          (customer)  { inspectionId, rating 1-5, comment? } -> review "pending"
// The Main Admin publishes or hides reviews with /api/admin/feedback (adminFeedback.routes.js).
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { createFeedbackService } from "../services/feedback.service.js";

const router = Router();
const feedback = createFeedbackService(db);

function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Feedback ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Could not ${action}. Please try again.`, data: null });
}

// Public: no login. Registered BEFORE verifyToken below.
const publicLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests. Please wait a minute and try again.",
});

router.get("/public", publicLimit, async (req, res) => {
  try {
    const data = await feedback.listPublic();
    res.status(200).json({ success: true, message: "Reviews retrieved", data });
  } catch (error) {
    sendError(res, error, "load the reviews");
  }
});

// Everything below: a logged-in customer
router.use(verifyToken, authorizeRoles("customer"));

router.get("/mine", async (req, res) => {
  try {
    const data = await feedback.listMine(req.user.customerId);
    res.status(200).json({ success: true, message: "Your services retrieved", data });
  } catch (error) {
    sendError(res, error, "load your services");
  }
});

router.post("/", async (req, res) => {
  try {
    const data = await feedback.submit(req.user.customerId, req.body);
    res.status(201).json({
      success: true,
      message: "Thank you! Your review will appear on our website once it has been checked.",
      data,
    });
  } catch (error) {
    sendError(res, error, "save your review");
  }
});

export default router;
