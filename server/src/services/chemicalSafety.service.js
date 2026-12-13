// Owner: Yasasmi (Main Admin). Safety details of a chemical and the services it may be used for.
// Saved on the chemical itself (inventoryItems/{id}):
//   serviceCategoryIds: ["pest_control", ...]     which services may use this chemical
//   safety: {
//     hazardLevel: "low" | "medium" | "high",
//     activeIngredient,                            optional, e.g. "Imidacloprid 0.03%"
//     sideEffects, precautions, firstAid,          copied from the label / safety data sheet
//     reEntryHours,                                hours people must stay out after treatment
//     extraCareFor: ["children", "pets", ...],     who needs extra care with this chemical
//     source,                                      where the details come from (label, SDS ...)
//     updatedByUid, updatedAt
//   }
// The system never writes safety advice itself: the Main Admin copies it from the product's
// label or safety data sheet and names the source (database/schema/collections.md rule).
import { FieldValue } from "firebase-admin/firestore";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export const HAZARD_LEVELS = ["low", "medium", "high"];

// Codes used by the customer's household answers too (see the treatment plan)
export const EXTRA_CARE = ["children", "older_adults", "pregnant", "pets", "food_areas", "breathing_problems"];

function checkText(value, field, min, max) {
  if (typeof value !== "string") throw httpError(400, `${field} is required`);
  const text = value.trim();
  if (text.length < min || text.length > max) {
    throw httpError(400, min > 0 ? `${field} must be ${min} to ${max} characters` : `${field} must be at most ${max} characters`);
  }
  return text;
}

// A chemical is ready for approval / treatment plans only when all of this is filled in
export function hasSafetyDetails(item) {
  return Boolean(
    item.safety &&
    item.safety.hazardLevel &&
    item.safety.sideEffects &&
    item.safety.precautions &&
    item.safety.firstAid &&
    Array.isArray(item.serviceCategoryIds) &&
    item.serviceCategoryIds.length > 0
  );
}

export function createChemicalSafetyService(db) {
  const items = db.collection("inventoryItems");

  // UPDATE: save the safety details and services of one chemical
  async function updateSafety(itemId, input = {}, uid) {
    const ref = items.doc(itemId);
    const doc = await ref.get();
    if (!doc.exists) throw httpError(404, "Inventory item not found");
    const item = doc.data();
    if (item.itemType !== "chemical") throw httpError(409, "Only chemicals have safety details");
    if (item.status !== "active") throw httpError(409, "Cannot edit an archived item");

    // Services: at least one, every one must exist and be active
    const serviceIds = input.serviceCategoryIds;
    if (!Array.isArray(serviceIds) || serviceIds.length === 0 || !serviceIds.every((id) => typeof id === "string" && id)) {
      throw httpError(400, "Choose at least one service this chemical may be used for");
    }
    const uniqueServices = [...new Set(serviceIds)];
    for (const id of uniqueServices) {
      const service = await db.collection("serviceCategories").doc(id).get();
      if (!service.exists || service.data().status !== "active") {
        throw httpError(400, `Unknown or archived service: ${id}`);
      }
    }

    if (!HAZARD_LEVELS.includes(input.hazardLevel)) {
      throw httpError(400, "Hazard level must be low, medium or high");
    }

    const reEntryHours = input.reEntryHours;
    if (typeof reEntryHours !== "number" || !Number.isInteger(reEntryHours) || reEntryHours < 0 || reEntryHours > 168) {
      throw httpError(400, "Stay-out time must be a whole number of hours from 0 to 168");
    }

    const extraCareFor = input.extraCareFor ?? [];
    if (!Array.isArray(extraCareFor) || !extraCareFor.every((code) => EXTRA_CARE.includes(code))) {
      throw httpError(400, `Extra care must be any of: ${EXTRA_CARE.join(", ")}`);
    }

    const safety = {
      hazardLevel: input.hazardLevel,
      activeIngredient: checkText(input.activeIngredient ?? "", "Active ingredient", 0, 120),
      sideEffects: checkText(input.sideEffects, "Side effects", 5, 1000),
      precautions: checkText(input.precautions, "Precautions", 5, 1500),
      firstAid: checkText(input.firstAid, "First aid", 5, 1000),
      reEntryHours,
      extraCareFor: EXTRA_CARE.filter((code) => extraCareFor.includes(code)), // fixed order, no duplicates
      source: checkText(input.source, "Source of the safety details", 3, 150),
      updatedByUid: uid,
      updatedAt: FieldValue.serverTimestamp(),
    };

    await ref.update({
      serviceCategoryIds: uniqueServices,
      safety,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const updated = await ref.get();
    return { id: updated.id, ...updated.data() };
  }

  return { updateSafety };
}
