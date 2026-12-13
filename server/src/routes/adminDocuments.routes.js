// Owner: Yasasmi (Main Admin). Safety and compliance documents.
// admin.routes.js connects it at /compliance-documents, so the paths are:
//   GET   /api/admin/compliance-documents              all documents (with expiry warnings)
//   POST  /api/admin/compliance-documents              add { title, documentType, referenceNumber, issuer,
//                                                            issuedAt, expiresAt, relatedItemId, visibleToCustomer }
//   PATCH /api/admin/compliance-documents/:id          edit details (goes back to "pending" if details change)
//   PATCH /api/admin/compliance-documents/:id/verify   mark as verified
//   PATCH /api/admin/compliance-documents/:id/reject   mark as rejected
//   PATCH /api/admin/compliance-documents/:id/archive  archive (never delete)
//   PATCH /api/admin/compliance-documents/:id/restore  make active again
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createDocumentsService } from "../services/documents.service.js";

const router = Router();
const documents = createDocumentsService(db);

function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Document ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} document`, data: null });
}

// Main Admin only
router.use(verifyToken, authorizeRoles("main_admin"));

router.get("/", async (req, res) => {
  try {
    const data = await documents.listAll();
    res.status(200).json({ success: true, message: "Documents retrieved", data });
  } catch (error) {
    sendError(res, error, "load");
  }
});

router.post("/", async (req, res) => {
  try {
    const data = await documents.create(req.body, req.user.uid);
    res.status(201).json({ success: true, message: "Document added", data });
  } catch (error) {
    sendError(res, error, "add");
  }
});

router.patch("/:id", async (req, res) => {
  try {
    const data = await documents.update(req.params.id, req.body);
    res.status(200).json({ success: true, message: "Document updated", data });
  } catch (error) {
    sendError(res, error, "update");
  }
});

// The four actions below differ only in the service function and the message
const ACTIONS = {
  verify: { run: (id, uid) => documents.verify(id, uid), message: "Document verified" },
  reject: { run: (id, uid) => documents.reject(id, uid), message: "Document rejected" },
  archive: { run: (id) => documents.archive(id), message: "Document archived" },
  restore: { run: (id) => documents.restore(id), message: "Document restored" },
};

for (const [action, { run, message }] of Object.entries(ACTIONS)) {
  router.patch(`/:id/${action}`, async (req, res) => {
    try {
      const data = await run(req.params.id, req.user.uid);
      res.status(200).json({ success: true, message, data });
    } catch (error) {
      sendError(res, error, action);
    }
  });
}

export default router;
