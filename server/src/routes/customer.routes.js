// Owner: Dulni (Customer). Mounted at /api/customers in app.js.
// Only the owner adds routes to this file.
import { Router } from "express";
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

export default router;
