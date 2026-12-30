// Owner: Sunera (Sub Admin). Quotations: the price for the work, sent to the
// customer after the inspection (see the project doc claude/quotations.md).
//
// quotations/{inspectionId}: one quotation per completed inspection.
//   inspectionId, requestId, customerId, locationId, serviceCategoryId,
//   version (1, 2, ...), lines: [{ description, quantity, unit, unitPrice, amount }],
//   subtotal, discount, taxRate, taxAmount, total, currency ("LKR"),
//   validUntil ("YYYY-MM-DD", Sri Lanka time), notes,
//   status: "sent" | "accepted" | "declined"   (the customer decides)
//   decidedAt, createdByUid, createdAt, updatedAt
//
// All money is worked out HERE on the server. The page only shows a preview,
// so nobody can change a price by editing the browser.
// The quotation is independent of the treatment plan: neither needs the other.
import { FieldValue, Timestamp } from "firebase-admin/firestore";

const QUOTATION_STATUSES = ["sent", "accepted", "declined"];
const MAX_LINES = 20;
const MAX_TAX_RATE = 30; // percent
const MAX_QUANTITY = 100000;
const MAX_UNIT_PRICE = 10000000; // LKR

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Firestore document -> plain JSON (id added, Timestamps as ISO strings)
function toPlain(doc) {
  const result = { id: doc.id };
  for (const [key, value] of Object.entries(doc.data())) {
    result[key] = value instanceof Timestamp ? value.toDate().toISOString() : value;
  }
  return result;
}

function checkId(id) {
  if (typeof id !== "string" || !id || id.includes("/")) {
    throw httpError(404, "Inspection not found");
  }
}

// Money to 2 decimals: 10.005 -> 10.01 (EPSILON fixes tiny floating-point errors)
export function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// "2026-12-22": today's date in Sri Lanka time
export function colomboToday(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

// "2026-02-30" is not a real date, so it is refused
function isRealDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

// Checks the Sub Admin's input and works out every amount.
// Returns the money fields to save, or throws a 400 error.
export function calculateQuotation(input = {}, today) {
  const { lines, discount = 0, taxRate = 0, validUntil } = input;

  if (!Array.isArray(lines) || lines.length === 0 || lines.length > MAX_LINES) {
    throw httpError(400, `Add 1 to ${MAX_LINES} lines`);
  }

  const cleanLines = lines.map((line, index) => {
    const number = index + 1;
    const description = typeof line?.description === "string" ? line.description.trim() : "";
    const unit = typeof line?.unit === "string" ? line.unit.trim() : "";
    const { quantity, unitPrice } = line || {};

    if (description.length < 2 || description.length > 200) {
      throw httpError(400, `Line ${number}: the description must be 2 to 200 characters`);
    }
    if (unit.length > 20) {
      throw httpError(400, `Line ${number}: the unit must be 20 characters or less`);
    }
    if (!isNumber(quantity) || quantity <= 0 || quantity > MAX_QUANTITY) {
      throw httpError(400, `Line ${number}: the quantity must be more than 0`);
    }
    if (!isNumber(unitPrice) || unitPrice < 0 || unitPrice > MAX_UNIT_PRICE) {
      throw httpError(400, `Line ${number}: the unit price must be 0 or more`);
    }

    return {
      description,
      quantity,
      unit,
      unitPrice: roundMoney(unitPrice),
      amount: roundMoney(quantity * unitPrice),
    };
  });

  const subtotal = roundMoney(cleanLines.reduce((sum, line) => sum + line.amount, 0));

  if (!isNumber(discount) || discount < 0) {
    throw httpError(400, "The discount must be 0 or more");
  }
  const cleanDiscount = roundMoney(discount);
  if (cleanDiscount > subtotal) {
    throw httpError(400, "The discount can't be more than the subtotal");
  }

  if (!isNumber(taxRate) || taxRate < 0 || taxRate > MAX_TAX_RATE) {
    throw httpError(400, `The tax must be 0 to ${MAX_TAX_RATE} percent`);
  }

  if (!isRealDate(validUntil)) {
    throw httpError(400, "Valid until must be a date (YYYY-MM-DD)");
  }
  if (validUntil < today) {
    throw httpError(400, "Valid until can't be in the past");
  }

  const taxAmount = roundMoney(((subtotal - cleanDiscount) * taxRate) / 100);
  const total = roundMoney(subtotal - cleanDiscount + taxAmount);

  return {
    lines: cleanLines,
    subtotal,
    discount: cleanDiscount,
    taxRate,
    taxAmount,
    total,
    currency: "LKR",
    validUntil,
  };
}

// clock: lets the tests choose "now"; the app always uses the real time
export function createQuotationsService(db, clock = () => new Date()) {
  // The quotation of one inspection, or null if there is none yet
  async function getQuotation(inspectionId) {
    checkId(inspectionId);
    const inspectionDoc = await db.collection("siteInspections").doc(inspectionId).get();
    if (!inspectionDoc.exists) throw httpError(404, "Inspection not found");

    const quotationDoc = await db.collection("quotations").doc(inspectionId).get();
    return quotationDoc.exists ? toPlain(quotationDoc) : null;
  }

  // Creates the quotation (version 1) or changes it (version 2, 3 ...).
  // Every change goes back to "sent", so the customer must accept again.
  async function saveQuotation(inspectionId, input = {}, createdByUid) {
    checkId(inspectionId);

    const money = calculateQuotation(input, colomboToday(clock()));
    const notes = typeof input.notes === "string" ? input.notes.trim() : "";
    if (notes.length > 1000) {
      throw httpError(400, "Notes must be 1000 characters or less");
    }

    const inspectionRef = db.collection("siteInspections").doc(inspectionId);
    const quotationRef = db.collection("quotations").doc(inspectionId);

    await db.runTransaction(async (transaction) => {
      // Reads first (Firestore needs reads before writes)
      const [inspectionDoc, existing] = await Promise.all([
        transaction.get(inspectionRef),
        transaction.get(quotationRef),
      ]);

      if (!inspectionDoc.exists) throw httpError(404, "Inspection not found");
      const inspection = inspectionDoc.data();
      if (inspection.status !== "completed") {
        throw httpError(409, "A quotation can only be made after the inspection is completed");
      }

      const requestDoc = await transaction.get(
        db.collection("serviceRequests").doc(inspection.requestId)
      );
      if (!requestDoc.exists) throw httpError(404, "Service request not found");

      // Only an accepted quotation is locked; a declined one can be changed
      if (existing.exists && existing.data().status === "accepted") {
        throw httpError(409, "The customer has accepted this quotation, so it can't be changed");
      }

      transaction.set(quotationRef, {
        inspectionId,
        requestId: inspection.requestId,
        customerId: inspection.customerId,
        locationId: inspection.locationId,
        serviceCategoryId: requestDoc.data().serviceCategoryId || null,
        version: existing.exists ? existing.data().version + 1 : 1,
        ...money,
        notes,
        status: "sent", // the customer must accept (again)
        decidedAt: null,
        createdByUid,
        createdAt: existing.exists ? existing.data().createdAt : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return toPlain(await quotationRef.get());
  }

  // All quotations for the Quotations page, newest change first,
  // with the customer's name added. Optional filter by status.
  async function listQuotations(status) {
    if (status !== undefined && !QUOTATION_STATUSES.includes(status)) {
      throw httpError(400, "Invalid status filter");
    }

    let query = db.collection("quotations");
    if (status) query = query.where("status", "==", status);
    const snapshot = await query.get();
    const quotations = snapshot.docs.map(toPlain);

    // Read each customer once, even if they have several quotations
    const customerIds = [...new Set(quotations.map((q) => q.customerId).filter(Boolean))];
    const customerDocs = await Promise.all(
      customerIds.map((id) => db.collection("customers").doc(id).get())
    );
    const names = {};
    for (const doc of customerDocs) {
      if (doc.exists) {
        names[doc.id] = doc.data().organizationName || doc.data().displayName || "";
      }
    }

    const today = colomboToday(clock());
    return quotations
      .map((q) => ({
        ...q,
        customerName: names[q.customerId] || "",
        expired: q.status === "sent" && q.validUntil < today, // shown on the page
      }))
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }

  return { getQuotation, saveQuotation, listQuotations };
}
