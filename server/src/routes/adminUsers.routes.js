// Owner: Yasasmi (Main Admin). User management (admin.routes.js connects it at /users):
//   GET   /api/admin/users               all users
//   POST  /api/admin/users               create a Sub Admin or Employee account
//   PATCH /api/admin/users/:uid/archive  archive (can no longer log in)
//   PATCH /api/admin/users/:uid/restore  make active again
import { Router } from "express";

import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createUsersService } from "../services/users.service.js";

const router = Router();
const users = createUsersService();

function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`User ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} user`, data: null });
}

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  try {
    const data = await users.listUsers();
    res.status(200).json({ success: true, message: "Users retrieved", data });
  } catch (error) {
    sendError(res, error, "load");
  }
});

router.post("/", async (req, res) => {
  try {
    const data = await users.createStaff(req.body);
    res.status(201).json({ success: true, message: "Staff account created", data });
  } catch (error) {
    sendError(res, error, "create");
  }
});

// req.user.uid = the logged-in admin, so they can't archive themselves
router.patch("/:uid/archive", async (req, res) => {
  try {
    const data = await users.archiveUser(req.params.uid, req.user.uid);
    res.status(200).json({ success: true, message: "User archived", data });
  } catch (error) {
    sendError(res, error, "archive");
  }
});

router.patch("/:uid/restore", async (req, res) => {
  try {
    const data = await users.restoreUser(req.params.uid, req.user.uid);
    res.status(200).json({ success: true, message: "User restored", data });
  } catch (error) {
    sendError(res, error, "restore");
  }
});

export default router;
