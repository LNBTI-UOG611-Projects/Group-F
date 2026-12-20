// Owner: Yasasmi (Main Admin). Customer reviews: read and publish or hide them.
// admin.routes.js connects it at /feedback, so the paths are:
//   GET   /api/admin/feedback                 all reviews (pending first)
//   PATCH /api/admin/feedback/:id/publish     show it on the home page
//   PATCH /api/admin/feedback/:id/hide        keep it off the home page
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createFeedbackService } from "../services/feedback.service.js";

const router = Router();
const feedback = createFeedbackService(db);

function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Review ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} review`, data: null });
}

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  try {
    const data = await feedback.listAll();
    res.status(200).json({ success: true, message: "Reviews retrieved", data });
  } catch (error) {
    sendError(res, error, "load");
  }
});

for (const [action, status, done] of [["publish", "published", "published"], ["hide", "hidden", "hidden"]]) {
  router.patch(`/:id/${action}`, async (req, res) => {
    try {
      const data = await feedback.moderate(req.params.id, status, req.user.uid);
      res.status(200).json({ success: true, message: `Review ${done}`, data });
    } catch (error) {
      sendError(res, error, action);
    }
  });
}

export default router;
