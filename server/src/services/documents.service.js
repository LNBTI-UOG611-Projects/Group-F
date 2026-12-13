// Owner: Yasasmi (Main Admin). Safety and compliance documents.
// Collection: complianceDocuments/{id} (database/schema/collections.md)
//   title, documentType, referenceNumber, issuer, issuedAt, expiresAt ("YYYY-MM-DD" or null),
//   relatedItemId (an inventory item, or null), visibleToCustomer (true/false),
//   verificationStatus ("pending" | "verified" | "rejected"), verifiedByUid, verifiedAt,
//   status ("active" | "archived"), createdByUid, createdAt, updatedAt
//
// Rules:
//   - A new document starts as "pending". Only the Main Admin verifies or rejects it.
//   - An expired document can't be verified ("only non-expired documents may be shown as verified").
//   - Changing the details of a document sends it back to "pending", so an approval is never
//     kept for details nobody checked. Changing only "visible to customers" keeps it.
//   - Records are never deleted: archive / restore.
import { FieldValue } from "firebase-admin/firestore";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export const DOCUMENT_TYPES = [
  "company_license",
  "chemical_registration",
  "safety_data_sheet",
  "certificate",
  "other",
];

const EXPIRING_SOON_DAYS = 30; // "expiring soon" warning starts 30 days before
const EDITABLE = ["title", "documentType", "referenceNumber", "issuer", "issuedAt", "expiresAt", "relatedItemId", "visibleToCustomer"];

// Today's date in Sri Lanka as "YYYY-MM-DD" (so "expired" changes at midnight Colombo time)
function todayInColombo() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Colombo" });
}

// Number of days from "today" to "date" (both "YYYY-MM-DD")
function daysBetween(today, date) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

// ---------- input checks ----------

function checkText(value, field, { min = 0, max }) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw httpError(400, `${field} must be text`);
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < min || text.length > max) {
    throw httpError(400, min > 0 ? `${field} must be ${min} to ${max} characters` : `${field} must be at most ${max} characters`);
  }
  return text;
}

// "" or null -> null; otherwise a real calendar date "YYYY-MM-DD"
function checkDate(value, field) {
  if (value === undefined || value === null || value === "") return null;
  const valid =
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00Z`).toISOString().startsWith(value); // rejects 2026-02-31
  if (!valid) throw httpError(400, `${field} must be a date like 2026-12-31`);
  return value;
}

function checkType(value) {
  if (!DOCUMENT_TYPES.includes(value)) {
    throw httpError(400, `Document type must be one of: ${DOCUMENT_TYPES.join(", ")}`);
  }
  return value;
}

export function createDocumentsService(db) {
  const collection = db.collection("complianceDocuments");
  const items = db.collection("inventoryItems");

  // Add the values the page needs but we don't store:
  //   expiryState: "none" | "ok" | "expiring_soon" | "expired", daysToExpiry, relatedItemName
  function toDocument(doc, itemNames = {}) {
    const data = doc.data();
    let expiryState = "none";
    let daysToExpiry = null;
    if (data.expiresAt) {
      daysToExpiry = daysBetween(todayInColombo(), data.expiresAt);
      expiryState = daysToExpiry < 0 ? "expired" : daysToExpiry <= EXPIRING_SOON_DAYS ? "expiring_soon" : "ok";
    }
    return {
      id: doc.id,
      ...data,
      expiryState,
      daysToExpiry,
      relatedItemName: data.relatedItemId ? itemNames[data.relatedItemId] || "(item not found)" : null,
    };
  }

  // id -> name for every inventory item (one read, used for the "Related item" column)
  async function itemNameMap() {
    const snapshot = await items.get();
    return Object.fromEntries(snapshot.docs.map((d) => [d.id, d.data().name]));
  }

  // relatedItemId must be an existing inventory item (or empty)
  async function checkRelatedItem(value) {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string") throw httpError(400, "Related item must be an inventory item id");
    const item = await items.doc(value).get();
    if (!item.exists) throw httpError(400, "Related inventory item not found");
    return value;
  }

  // Check every field that was sent; returns only those fields, cleaned
  async function cleanFields(input, { creating }) {
    const fields = {};
    if (creating || "title" in input) fields.title = checkText(input.title, "Title", { min: 2, max: 120 });
    if (creating || "documentType" in input) fields.documentType = checkType(input.documentType);
    if (creating || "referenceNumber" in input) fields.referenceNumber = checkText(input.referenceNumber, "Reference number", { max: 60 });
    if (creating || "issuer" in input) fields.issuer = checkText(input.issuer, "Issuer", { max: 100 });
    if (creating || "issuedAt" in input) fields.issuedAt = checkDate(input.issuedAt, "Issue date");
    if (creating || "expiresAt" in input) fields.expiresAt = checkDate(input.expiresAt, "Expiry date");
    if (creating || "relatedItemId" in input) fields.relatedItemId = await checkRelatedItem(input.relatedItemId);
    if (creating || "visibleToCustomer" in input) {
      const visible = input.visibleToCustomer ?? false;
      if (typeof visible !== "boolean") throw httpError(400, "Visible to customers must be true or false");
      fields.visibleToCustomer = visible;
    }
    return fields;
  }

  function checkDateOrder(issuedAt, expiresAt) {
    if (issuedAt && expiresAt && expiresAt < issuedAt) {
      throw httpError(400, "Expiry date can't be before the issue date");
    }
  }

  // Load a document or fail with 404
  async function findOrFail(id) {
    const ref = collection.doc(id);
    const snapshot = await ref.get();
    if (!snapshot.exists) throw httpError(404, "Document not found");
    return { ref, data: snapshot.data() };
  }

  async function returnFresh(ref) {
    const [snapshot, names] = await Promise.all([ref.get(), itemNameMap()]);
    return toDocument(snapshot, names);
  }

  // READ: every document. Soonest expiry first (expired ones at the top), no expiry last.
  async function listAll() {
    const [snapshot, names] = await Promise.all([collection.get(), itemNameMap()]);
    return snapshot.docs
      .map((doc) => toDocument(doc, names))
      .sort((a, b) => {
        if (a.expiresAt && b.expiresAt && a.expiresAt !== b.expiresAt) return a.expiresAt.localeCompare(b.expiresAt);
        if (a.expiresAt && !b.expiresAt) return -1;
        if (!a.expiresAt && b.expiresAt) return 1;
        return a.title.localeCompare(b.title);
      });
  }

  // CREATE: always starts as "pending" and "active"
  async function create(input = {}, uid) {
    const fields = await cleanFields(input, { creating: true });
    checkDateOrder(fields.issuedAt, fields.expiresAt);

    const ref = await collection.add({
      ...fields,
      verificationStatus: "pending",
      verifiedByUid: null,
      verifiedAt: null,
      status: "active",
      createdByUid: uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return returnFresh(ref);
  }

  // UPDATE: change details. Any change except "visibleToCustomer" sends it back to "pending".
  async function update(id, input = {}) {
    const keys = Object.keys(input);
    if (keys.length === 0 || keys.some((key) => !EDITABLE.includes(key))) {
      throw httpError(400, `Only these fields can be changed: ${EDITABLE.join(", ")}`);
    }

    const { ref, data } = await findOrFail(id);
    if (data.status !== "active") throw httpError(409, "Cannot edit an archived document");

    const changes = await cleanFields(input, { creating: false });
    checkDateOrder(changes.issuedAt ?? data.issuedAt, changes.expiresAt ?? data.expiresAt);

    // Did any detail really change (ignoring fields sent with the same value)?
    const detailChanged = Object.keys(changes).some(
      (key) => key !== "visibleToCustomer" && changes[key] !== (data[key] ?? null)
    );
    if (detailChanged && data.verificationStatus !== "pending") {
      changes.verificationStatus = "pending";
      changes.verifiedByUid = null;
      changes.verifiedAt = null;
    }

    await ref.update({ ...changes, updatedAt: FieldValue.serverTimestamp() });
    return returnFresh(ref);
  }

  // VERIFY or REJECT (Main Admin checked the real document)
  async function review(id, decision, uid) {
    const { ref, data } = await findOrFail(id);
    if (data.status !== "active") throw httpError(409, "Cannot review an archived document");
    if (data.verificationStatus === decision) throw httpError(409, `Document is already ${decision}`);
    if (decision === "verified" && data.expiresAt && data.expiresAt < todayInColombo()) {
      throw httpError(409, "An expired document can't be verified. Add the renewed document instead");
    }

    await ref.update({
      verificationStatus: decision,
      verifiedByUid: uid,
      verifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return returnFresh(ref);
  }

  // ARCHIVE / RESTORE (never delete)
  async function setStatus(id, status) {
    const { ref, data } = await findOrFail(id);
    if (data.status === status) throw httpError(409, `Document is already ${status}`);
    await ref.update({ status, updatedAt: FieldValue.serverTimestamp() });
    return returnFresh(ref);
  }

  return {
    listAll,
    create,
    update,
    verify: (id, uid) => review(id, "verified", uid),
    reject: (id, uid) => review(id, "rejected", uid),
    archive: (id) => setStatus(id, "archived"),
    restore: (id) => setStatus(id, "active"),
  };
}
