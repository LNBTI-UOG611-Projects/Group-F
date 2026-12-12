// Owner: Yasasmi (Main Admin).
// Category CRUD for the Main Admin. admin.routes.js connects it twice:
//   router.use("/pest-categories", pestCategoriesRouter);
//   router.use("/service-categories", serviceCategoriesRouter);
// so the paths are /api/admin/pest-categories and /api/admin/service-categories (§4).
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createCategoryService } from "../services/categories.service.js";

// Sends errors in our standard format (§4).
// Errors with a status (400, 404, 409) come from the service's checks;
// anything else is unexpected, so it's logged and sent as 500.
function sendError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Category ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} category`, data: null });
}

// Builds the same four routes for either category list.
function createCategoryRouter(collectionName, options) {
  const router = Router();
  const categories = createCategoryService(db, collectionName, options);

  // Main Admin only
  router.use(verifyToken, authorizeRoles("main_admin"));

  // GET / : all categories (active and archived)
  router.get("/", async (req, res) => {
    try {
      const data = await categories.listAll();
      res.status(200).json({ success: true, message: "Categories retrieved", data });
    } catch (error) {
      sendError(res, error, "load");
    }
  });

  // POST / : create a category { name, description? }
  router.post("/", async (req, res) => {
    try {
      const data = await categories.create(req.body);
      res.status(201).json({ success: true, message: "Category created", data });
    } catch (error) {
      sendError(res, error, "create");
    }
  });

  // PATCH /:id : rename or change the description
  router.patch("/:id", async (req, res) => {
    try {
      const data = await categories.update(req.params.id, req.body);
      res.status(200).json({ success: true, message: "Category updated", data });
    } catch (error) {
      sendError(res, error, "update");
    }
  });

  // PATCH /:id/archive : archive (never delete)
  router.patch("/:id/archive", async (req, res) => {
    try {
      const data = await categories.archive(req.params.id);
      res.status(200).json({ success: true, message: "Category archived", data });
    } catch (error) {
      sendError(res, error, "archive");
    }
  });

  // PATCH /:id/restore : make an archived category active again
  router.patch("/:id/restore", async (req, res) => {
    try {
      const data = await categories.restore(req.params.id);
      res.status(200).json({ success: true, message: "Category restored", data });
    } catch (error) {
      sendError(res, error, "restore");
    }
  });

  return router;
}

export const pestCategoriesRouter = createCategoryRouter("pestCategories");
export const serviceCategoriesRouter = createCategoryRouter("serviceCategories", { hasDescription: true });
