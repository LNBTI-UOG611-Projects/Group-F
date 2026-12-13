// Owner: Yasasmi (Main Admin). Mounted at /api/categories in app.js.
// Only the owner adds routes to this file.
// Active category lists for any logged-in user (e.g. the customer's request form),
// and the approved chemicals list that customers can view (GET /api/categories/chemicals).
// GET /api/categories/approved-chemicals is the same list for visitors (no login).
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken } from "../middleware/auth.js";
import { createCategoryService } from "../services/categories.service.js";
import { createChemicalsService } from "../services/chemicals.service.js";

const router = Router();
const pestCategories = createCategoryService(db, "pestCategories");
const serviceCategories = createCategoryService(db, "serviceCategories", { hasDescription: true });
const chemicals = createChemicalsService(db);

// GET /api/categories/approved-chemicals  (PUBLIC: no login, for the home page)
// The same list customers see: approved chemicals, their safety details, and the
// authority documents that are verified, not expired and marked "Customers may see".
// It must stay above router.use(verifyToken) so visitors can read it.
router.get("/approved-chemicals", async (req, res) => {
  try {
    const data = await chemicals.listApprovedForCustomers();
    res.status(200).json({ success: true, message: "Approved chemicals retrieved", data });
  } catch (error) {
    console.error("Public approved chemicals error:", error);
    res.status(500).json({ success: false, message: "Failed to load approved chemicals", data: null });
  }
});

// Any logged-in role may read these lists (everything below this line)
router.use(verifyToken);

// GET /api/categories/pests
router.get("/pests", async (req, res) => {
  try {
    const data = await pestCategories.listActive();
    res.status(200).json({ success: true, message: "Pest categories retrieved", data });
  } catch (error) {
    console.error("Pest category list error:", error);
    res.status(500).json({ success: false, message: "Failed to load pest categories", data: null });
  }
});

// GET /api/categories/services
router.get("/services", async (req, res) => {
  try {
    const data = await serviceCategories.listActive();
    res.status(200).json({ success: true, message: "Service categories retrieved", data });
  } catch (error) {
    console.error("Service category list error:", error);
    res.status(500).json({ success: false, message: "Failed to load service categories", data: null });
  }
});

// GET /api/categories/chemicals
// Approved chemicals with their authority documents (verified, not expired, shown to customers)
router.get("/chemicals", async (req, res) => {
  try {
    const data = await chemicals.listApprovedForCustomers();
    res.status(200).json({ success: true, message: "Approved chemicals retrieved", data });
  } catch (error) {
    console.error("Approved chemicals list error:", error);
    res.status(500).json({ success: false, message: "Failed to load approved chemicals", data: null });
  }
});

export default router;
