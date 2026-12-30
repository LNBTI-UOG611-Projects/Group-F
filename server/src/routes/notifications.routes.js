// Owner: Yasasmi (Leader). The notification bell for EVERY signed-in role. Mounted at /api/notifications.
//   GET   /api/notifications            my notifications (newest first) and how many are unread
//   PATCH /api/notifications/read-all   mark all of mine as read
//   PATCH /api/notifications/:id/read   mark one of mine as read (404 if it is not mine)
// The person is always req.user.uid (from the login), never an id sent by the browser.
import { Router } from "express";

import { verifyToken } from "../middleware/auth.js";
import { notifier as notifications } from "../services/notifier.js";

const router = Router();
router.use(verifyToken);

const send = (res, message, data) => res.status(200).json({ success: true, message, data });

router.get("/", async (req, res) => send(res, "Notifications retrieved", await notifications.list(req.user.uid)));
router.patch("/read-all", async (req, res) => send(res, "Notifications marked as read", await notifications.markAllRead(req.user.uid)));
router.patch("/:id/read", async (req, res) => send(res, "Notification marked as read", await notifications.markRead(req.user.uid, req.params.id)));

export default router;
