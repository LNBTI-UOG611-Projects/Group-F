// Owner: Yasasmi (Main Admin). Company contact details shown on the public home page.
// One document: settings/company  { hotline, email, address, updatedAt, updatedBy }.
// If a field was never saved, the home page keeps the text that is built into the web app.
import { FieldValue } from "firebase-admin/firestore";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Remove control characters and extra spaces from text typed by a person
const clean = (value) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Each rule returns the cleaned value, or throws a 400 that tells the person what to fix
const RULES = {
  hotline(value) {
    const text = clean(value);
    const digits = text.replace(/[\s-]/g, "");
    if (!/^\+?\d{9,15}$/.test(digits) || text.length > 20) {
      throw httpError(400, "Hotline must be a phone number such as 076 313 8402 (9 to 15 digits).");
    }
    return text;
  },
  email(value) {
    const text = clean(value).toLowerCase();
    if (!EMAIL_PATTERN.test(text) || text.length > 120) throw httpError(400, "Please enter a valid email address.");
    return text;
  },
  address(value) {
    const text = clean(value);
    if (text.length < 5 || text.length > 200) throw httpError(400, "Address must be 5 to 200 characters.");
    return text;
  },
};

export function createSettingsService(db) {
  const ref = db.collection("settings").doc("company");

  // Only the three fields the home page shows. Missing = null.
  async function getCompany() {
    const doc = await ref.get();
    const d = doc.exists ? doc.data() : {};
    return {
      hotline: d.hotline ?? null,
      email: d.email ?? null,
      address: d.address ?? null,
      updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : null,
    };
  }

  // PATCH: change only the fields that were sent
  async function updateCompany(body, adminUid) {
    const changes = {};
    for (const field of Object.keys(RULES)) {
      if (body && body[field] !== undefined) changes[field] = RULES[field](body[field]);
    }
    if (Object.keys(changes).length === 0) throw httpError(400, "Send at least one of: hotline, email, address.");
    await ref.set({ ...changes, updatedAt: FieldValue.serverTimestamp(), updatedBy: adminUid }, { merge: true });
    return getCompany();
  }

  return { getCompany, updateCompany };
}
