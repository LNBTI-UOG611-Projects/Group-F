// Owner: Yasasmi (Main Admin).
// Inventory API. It is connected inside admin.routes.js with
//   router.use("/inventory", inventoryRouter);
// so every path below starts with /api/admin/inventory (INTERIM_PLAN §4–§5).
import { Router } from "express";

import { db } from "../config/firebaseAdmin.js";
import { verifyToken, authorizeRoles } from "../middleware/auth.js";
import { createInventoryService } from "../services/inventory.service.js";
import { createStockService } from "../services/stock.service.js";
import { createChemicalSafetyService } from "../services/chemicalSafety.service.js";

const router = Router();
const inventory = createInventoryService(db);
const stock = createStockService(db);
const chemicalSafety = createChemicalSafetyService(db);

// Every inventory request needs a valid login (verifyToken)
// and the Main Admin role (authorizeRoles).
router.use(verifyToken, authorizeRoles("main_admin"));

// GET /api/admin/inventory
router.get("/", async (req, res) => {
  try {
    const items = await inventory.getAllItems();

    res.status(200).json({
      success: true,
      message: "Inventory items retrieved",
      data: items,
    });
  } catch (error) {
    console.error("Inventory read error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve inventory",
      data: null,
    });
  }
});

// POST /api/admin/inventory
router.post("/", async (req, res) => {
  try {
    const item = await inventory.addItem(req.body);

    res.status(201).json({
      success: true,
      message: "Inventory item created",
      data: item,
    });
  } catch (error) {
    // Validation errors; unexpected failures are 500.
    const validationErrors = [
      "Valid item name is required",
      "Invalid inventory item type",
      "Invalid SKU",
      "Valid unit is required",
      "Reorder level must be nonnegative",
      "Invalid pest categories",
      "Unknown or inactive pest category",
    ];

    if (validationErrors.includes(error.message)) {
      return res.status(400).json({
        success: false,
        message: error.message,
        data: null,
      });
    }

    console.error("Inventory creation error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create inventory item",
      data: null,
    });
  }
});

// PATCH /api/admin/inventory/:itemId
router.patch("/:itemId", async (req, res) => {
  try {
    const updatedItem = await inventory.updateItem(
      req.params.itemId,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Inventory item updated",
      data: updatedItem,
    });
  } catch (error) {
    const messages = [
      "Invalid inventory item ID",
      "Invalid update data",
      "Invalid update fields",
      "Invalid item name",
      "Invalid reorder level",
      "Invalid pest categories",
      "Unknown pest category",
      "Inventory item not found",
      "Cannot edit archived item",
    ];

    if (messages.includes(error.message)) {
      const status =
        error.message === "Inventory item not found"
          ? 404
          : error.message === "Cannot edit archived item"
            ? 409
            : 400;

      return res.status(status).json({
        success: false,
        message: error.message,
        data: null,
      });
    }

    console.error("Inventory update error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update inventory item",
      data: null,
    });
  }
});

// PATCH /api/admin/inventory/:itemId/archive
router.patch("/:itemId/archive", async (req, res) => {
  try {
    const result = await inventory.archiveItem(req.params.itemId);

    return res.status(200).json({
      success: true,
      message: result.message,
      data: { id: result.id },
    });
  } catch (error) {
    const statusMap = {
      "Invalid inventory item ID": 400,
      "Inventory item not found": 404,
      "Item already archived": 409,
      "Cannot archive item with reserved stock": 409,
    };

    if (Object.prototype.hasOwnProperty.call(statusMap, error.message)) {
      return res.status(statusMap[error.message]).json({
        success: false,
        message: error.message,
        data: null,
      });
    }

    console.error("Inventory archive error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to archive inventory item",
      data: null,
    });
  }
});

// PATCH /api/admin/inventory/:itemId/restore
router.patch("/:itemId/restore", async (req, res) => {
  try {
    const result = await inventory.restoreItem(req.params.itemId);

    return res.status(200).json({
      success: true,
      message: result.message,
      data: { id: result.id, status: "active" },
    });
  } catch (error) {
    const statusMap = {
      "Invalid inventory item ID": 400,
      "Inventory item not found": 404,
      "Item already active": 409,
    };

    if (Object.prototype.hasOwnProperty.call(statusMap, error.message)) {
      return res.status(statusMap[error.message]).json({
        success: false,
        message: error.message,
        data: null,
      });
    }

    console.error("Inventory restore error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to restore inventory item",
      data: null,
    });
  }
});

// ---------- Stock movements and chemical approval (stock.service.js) ----------

// Errors from stock.service.js carry their HTTP status; anything else is a 500
function sendStockError(res, error, action) {
  if (error.status) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  console.error(`Stock ${action} error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action}`, data: null });
}

// GET /api/admin/inventory/:itemId/movements : stock history, newest first
router.get("/:itemId/movements", async (req, res) => {
  try {
    const data = await stock.listMovements(req.params.itemId);
    res.status(200).json({ success: true, message: "Stock movements retrieved", data });
  } catch (error) {
    sendStockError(res, error, "load stock movements");
  }
});

// POST /api/admin/inventory/:itemId/movements : { movementType: "receipt" | "consumption", quantity, notes }
router.post("/:itemId/movements", async (req, res) => {
  try {
    const data = await stock.recordMovement(req.params.itemId, req.body, req.user.uid);
    const label = data.movementType === "receipt" ? "Stock received" : "Stock issued";
    res.status(201).json({ success: true, message: label, data });
  } catch (error) {
    sendStockError(res, error, "record the stock movement");
  }
});

// PATCH /api/admin/inventory/:itemId/safety : save a chemical's safety details and services
// { serviceCategoryIds, hazardLevel, activeIngredient, sideEffects, precautions, firstAid,
//   reEntryHours, extraCareFor, source }   (chemicalSafety.service.js)
router.patch("/:itemId/safety", async (req, res) => {
  try {
    const data = await chemicalSafety.updateSafety(req.params.itemId, req.body, req.user.uid);
    res.status(200).json({ success: true, message: "Safety details saved", data });
  } catch (error) {
    sendStockError(res, error, "save the safety details");
  }
});

// PATCH /api/admin/inventory/:itemId/approve : approve a chemical waiting for review
router.patch("/:itemId/approve", async (req, res) => {
  try {
    const data = await stock.approveChemical(req.params.itemId, req.user.uid);
    res.status(200).json({ success: true, message: "Chemical approved", data });
  } catch (error) {
    sendStockError(res, error, "approve the chemical");
  }
});

export default router;
