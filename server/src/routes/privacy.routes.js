// Owner: Yasasmi (Leader). Privacy for EVERY signed-in role. Mounted at /api/privacy.
//   GET  /api/privacy/consent    my consent (is the current policy accepted, and when?)
//   PUT  /api/privacy/consent    body { accept: true }  (the person accepts the current policy)
//   GET  /api/privacy/my-data    everything we keep about me (the page saves it as a file)
//   GET  /api/privacy/requests   my privacy requests
//   POST /api/privacy/requests   body { type: "copy" | "correction" | "deletion", note }  -> 201
// The person is always req.user (from the login), never an id sent by the browser.
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken } from "../middleware/auth.js";
import { notifier } from "../services/notifier.js";
import { createPrivacyService } from "../services/privacy.service.js";

const router = Router();
const privacy = createPrivacyService(db, { notifier });

router.use(verifyToken);

const send = (res, status, message, data) => res.status(status).json({ success: true, message, data });

router.get("/consent", async (req, res) => send(res, 200, "Consent retrieved", await privacy.getConsent(req.user)));
router.put("/consent", async (req, res) => send(res, 200, "Privacy choices saved", await privacy.saveConsent(req.user, req.body)));
router.get("/my-data", async (req, res) => send(res, 200, "Your data retrieved", await privacy.exportMyData(req.user)));
router.get("/requests", async (req, res) => send(res, 200, "Requests retrieved", await privacy.listMine(req.user)));
router.post("/requests", async (req, res) => send(res, 201, "Request sent", await privacy.createRequest(req.user, req.body)));

export default router;
