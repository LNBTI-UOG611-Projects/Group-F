// Owner: Yasasmi (Main Admin).
// Leave approval (§4). admin.routes.js connects it with:
//   router.use("/leave-requests", leaveRequestsRouter);
//   GET   /api/admin/leave-requests          (optional ?status=pending)
//   PATCH /api/admin/leave-requests/:id      body { "status": "approved" | "rejected" }
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createAdminService } from "../services/admin.service.js";
import { notifier } from "../services/notifier.js";

const router = Router();
const admin = createAdminService(db);

// Sends errors in our standard format (§4)
function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Leave request ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} leave request`, data: null });
}

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

// GET / : list leave requests, newest first
router.get("/", async (req, res) => {
  try {
    const data = await admin.listLeaveRequests(req.query.status);
    res.status(200).json({ success: true, message: "Leave requests retrieved", data });
  } catch (error) {
    sendError(res, error, "load");
  }
});

// PATCH /:id : approve or reject. The reviewer is the logged-in admin
// (req.user.uid from verifyToken), never an ID sent by the browser.
router.patch("/:id", async (req, res) => {
  try {
    const data = await admin.reviewLeaveRequest(req.params.id, req.body, req.user.uid);
    // Tell the employee (never blocks or breaks the approval if it fails)
    await notifier.notifyEmployee(data.employeeId, {
      type: `leave_${data.status}`,
      title: data.status === "approved" ? "Leave approved" : "Leave not approved",
      message: data.status === "approved" ? "Your leave request was approved." : "Your leave request was not approved. Please contact the office if you have questions.",
      link: "/employee/leave-requests",
    });
    res.status(200).json({ success: true, message: `Leave request ${data.status}`, data });
  } catch (error) {
    sendError(res, error, "review");
  }
});

export default router;
