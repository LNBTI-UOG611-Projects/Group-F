// Owner: Yasasmi (Main Admin). Stock movements and chemical approval.
// Stock only changes through movements, so every change has a history record:
//   stockMovements/{id}: inventoryItemId, movementType, quantity, quantityAfter,
//                        notes, recordedByUid, createdAt   (same shape as the seed)
//   movementType: "receipt"     = stock received (adds)
//                 "consumption" = stock issued / used (subtracts)
// Movements are never edited or deleted.
import { FieldValue } from "firebase-admin/firestore";
import { hasSafetyDetails } from "./chemicalSafety.service.js";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const MOVEMENT_TYPES = ["receipt", "consumption"];

// Firestore timestamp -> milliseconds, for sorting
const toMillis = (value) => (value?.toMillis ? value.toMillis() : 0);

export function createStockService(db) {
  const items = db.collection("inventoryItems");
  const movements = db.collection("stockMovements");

  // CREATE: receive or issue stock, in one transaction with the item update
  async function recordMovement(itemId, input = {}, recordedByUid) {
    const { movementType } = input;
    const quantity = Number(input.quantity);
    const notes = typeof input.notes === "string" ? input.notes.trim().slice(0, 200) : "";

    if (!MOVEMENT_TYPES.includes(movementType)) {
      throw httpError(400, 'Movement type must be "receipt" or "consumption"');
    }
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 100000) {
      throw httpError(400, "Quantity must be a whole number greater than 0");
    }

    const itemRef = items.doc(itemId);
    const movementRef = movements.doc(); // new ID
    let quantityAfter;

    await db.runTransaction(async (transaction) => {
      const itemDoc = await transaction.get(itemRef);
      if (!itemDoc.exists) throw httpError(404, "Inventory item not found");

      const item = itemDoc.data();
      if (item.status !== "active") throw httpError(409, "Cannot change stock of an archived item");

      const onHand = item.quantityOnHand || 0;
      const reserved = item.quantityReserved || 0;
      quantityAfter = movementType === "receipt" ? onHand + quantity : onHand - quantity;

      // Never below what is reserved for jobs (and never below 0)
      if (quantityAfter < reserved) {
        throw httpError(409, `Not enough stock: ${onHand - reserved} ${item.unit} available`);
      }

      transaction.update(itemRef, {
        quantityOnHand: quantityAfter,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(movementRef, {
        inventoryItemId: itemId,
        movementType,
        quantity,
        quantityAfter,
        notes,
        recordedByUid,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return { id: movementRef.id, inventoryItemId: itemId, movementType, quantity, quantityAfter, notes };
  }

  // READ: history of one item, newest first (where() only, sorted in JavaScript)
  async function listMovements(itemId) {
    const itemDoc = await items.doc(itemId).get();
    if (!itemDoc.exists) throw httpError(404, "Inventory item not found");

    const snapshot = await movements.where("inventoryItemId", "==", itemId).get();
    return snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  }

  // UPDATE: approve a chemical that is waiting for review
  async function approveChemical(itemId, approvedByUid) {
    const itemRef = items.doc(itemId);
    const itemDoc = await itemRef.get();
    if (!itemDoc.exists) throw httpError(404, "Inventory item not found");

    const item = itemDoc.data();
    if (item.itemType !== "chemical") throw httpError(409, "Only chemicals need approval");
    if (item.approvalStatus !== "pending_review") throw httpError(409, "This chemical is already approved");
    // Supervisor request: no approval without side effects, precautions, first aid and services
    if (!hasSafetyDetails(item)) {
      throw httpError(409, "Add the safety details and services first (Safety button), then approve");
    }

    await itemRef.update({
      approvalStatus: "approved",
      approvedByUid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { id: itemId, approvalStatus: "approved" };
  }

  return { recordMovement, listMovements, approveChemical };
}
