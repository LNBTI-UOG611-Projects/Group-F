// Owner: Dulni (Customer). Mounted at /api/customers in app.js.
// Only the owner adds routes to this file.
import express, { Router } from "express";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import * as customerService from "../services/customer.service.js";

const router = Router();

// Every route below needs:
// 1. a valid login token (verifyToken), which also fills in req.user
// 2. the "customer" role (authorizeRoles)
router.use(verifyToken, authorizeRoles("customer"));

// 3. a customerId on the user's profile. "My" data is always looked up with
// req.user.customerId, never with an ID sent from the browser (INTERIM_PLAN section 4).
router.use((req, res, next) => {
  if (!req.user.customerId) {
    return res.status(403).json({
      success: false,
      message: "This account has no customer profile",
      data: null,
    });
  }
  next();
});

// Note: if a service function throws an error, Express 5 passes it to the
// error handler in app.js, which replies { success: false, message, data: null }.

// ---------- My profile ----------

// GET /api/customers/profile
router.get("/profile", async (req, res) => {
  const profile = await customerService.getProfile(req.user.customerId, req.user.email);
  res.status(200).json({ success: true, message: "Profile retrieved", data: profile });
});

// PATCH /api/customers/profile
router.patch("/profile", async (req, res) => {
  const profile = await customerService.updateProfile(req.user.customerId, req.user.email, req.body);
  res.status(200).json({ success: true, message: "Profile updated", data: profile });
});

// ---------- Service locations ----------

// GET /api/customers/locations
router.get("/locations", async (req, res) => {
  const locations = await customerService.listLocations(req.user.customerId);
  res.status(200).json({ success: true, message: "Locations retrieved", data: locations });
});

// POST /api/customers/locations
router.post("/locations", async (req, res) => {
  const location = await customerService.createLocation(req.user.customerId, req.body);
  res.status(201).json({ success: true, message: "Location created", data: location });
});

// PATCH /api/customers/locations/:id
router.patch("/locations/:id", async (req, res) => {
  const location = await customerService.updateLocation(
    req.user.customerId,
    req.params.id,
    req.body
  );
  res.status(200).json({ success: true, message: "Location updated", data: location });
});

// PATCH /api/customers/locations/:id/archive
router.patch("/locations/:id/archive", async (req, res) => {
  const location = await customerService.archiveLocation(req.user.customerId, req.params.id);
  res.status(200).json({ success: true, message: "Location archived", data: location });
});

// PATCH /api/customers/locations/:id/unarchive  (restore an archived location)
router.patch("/locations/:id/unarchive", async (req, res) => {
  const location = await customerService.unarchiveLocation(req.user.customerId, req.params.id);
  res.status(200).json({ success: true, message: "Location restored", data: location });
});

// ---------- Service requests ----------

// GET /api/customers/service-requests
router.get("/service-requests", async (req, res) => {
  const requests = await customerService.listRequests(req.user.customerId);
  res.status(200).json({ success: true, message: "Service requests retrieved", data: requests });
});

// GET /api/customers/service-requests/:id
router.get("/service-requests/:id", async (req, res) => {
  const request = await customerService.getRequest(req.user.customerId, req.params.id);
  res.status(200).json({ success: true, message: "Service request retrieved", data: request });
});

// POST /api/customers/service-requests
router.post("/service-requests", async (req, res) => {
  const request = await customerService.createRequest(req.user.customerId, req.body);
  res.status(201).json({ success: true, message: "Service request submitted", data: request });
});

// PATCH /api/customers/service-requests/:id  (edit, only while "pending")
router.patch("/service-requests/:id", async (req, res) => {
  const request = await customerService.updateRequest(
    req.user.customerId,
    req.params.id,
    req.body
  );
  res.status(200).json({ success: true, message: "Service request updated", data: request });
});

// PATCH /api/customers/service-requests/:id/cancel
router.patch("/service-requests/:id/cancel", async (req, res) => {
  const request = await customerService.cancelRequest(req.user.customerId, req.params.id);
  res.status(200).json({ success: true, message: "Service request cancelled", data: request });
});

// ---------- Photos of a service request ----------
// A photo is sent as the image itself (Content-Type image/jpeg, png or webp),
// not as JSON, so this route reads the raw bytes (at most 700 KB).
const readPhoto = express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "700kb" });

// POST /api/customers/service-requests/:id/photos
router.post("/service-requests/:id/photos", readPhoto, async (req, res) => {
  const photo = await customerService.addRequestPhoto(
    req.user.customerId,
    req.params.id,
    req.get("Content-Type"),
    req.body
  );
  res.status(201).json({ success: true, message: "Photo added", data: photo });
});

// GET /api/customers/service-requests/:id/photos  (list, without the images)
router.get("/service-requests/:id/photos", async (req, res) => {
  const photos = await customerService.listRequestPhotos(req.user.customerId, req.params.id);
  res.status(200).json({ success: true, message: "Photos retrieved", data: photos });
});

// GET /api/customers/service-requests/:id/photos/:photoId  (the image itself)
router.get("/service-requests/:id/photos/:photoId", async (req, res) => {
  const photo = await customerService.getRequestPhoto(
    req.user.customerId,
    req.params.id,
    req.params.photoId
  );
  res.type(photo.contentType).send(photo.image);
});

// DELETE /api/customers/service-requests/:id/photos/:photoId
router.delete("/service-requests/:id/photos/:photoId", async (req, res) => {
  const result = await customerService.deleteRequestPhoto(
    req.user.customerId,
    req.params.id,
    req.params.photoId
  );
  res.status(200).json({ success: true, message: "Photo removed", data: result });
});

// A photo bigger than 700 KB: reply with a clear message in our standard format
router.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Each photo must be smaller than 700 KB",
      data: null,
    });
  }
  next(err);
});

// ---------- Treatment plans (my permission before chemicals are used) ----------

// GET /api/customers/treatment-plans
router.get("/treatment-plans", async (req, res) => {
  const plans = await customerService.listTreatmentPlans(req.user.customerId);
  res.status(200).json({ success: true, message: "Treatment plans retrieved", data: plans });
});

// PATCH /api/customers/treatment-plans/:id/decision
// Body: { decision: "accepted" | "declined", version, acknowledged }
router.patch("/treatment-plans/:id/decision", async (req, res) => {
  const plan = await customerService.decideTreatmentPlan(
    req.user.customerId,
    req.params.id,
    req.body,
    req.user.uid
  );
  const message = plan.status === "accepted" ? "Thank you, you agreed to the treatment" : "You declined the treatment";
  res.status(200).json({ success: true, message, data: plan });
});

export default router;
