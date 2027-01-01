// Owner: Yasasmi (Leader). Privacy: consent records, "download my data" and privacy requests.
// Written with the Sri Lanka Personal Data Protection Act, No. 9 of 2022 in mind (a student project,
// not legal advice). It never invents anything: every answer comes from what is stored.
//
//   privacyConsents/{uid}   uid, policyVersion, acceptedAt, history[], updatedAt
//   privacyRequests/{id}    uid, email, role, customerId, name, type, note, status "open"|"completed"|"rejected",
//                           response, createdAt, dueBy ("YYYY-MM-DD", our own target), decidedAt, decidedByUid
//
// Rules the server enforces (the pages cannot bypass them):
//  - a person only ever reads and changes THEIR OWN consent, data and requests (the uid comes from the login)
//  - "download my data" holds only that person's own records; internal staff ids and other people's data are left out
//  - one open request per type; only the Main Admin answers, and a refusal needs a reason
//  - nothing is deleted here: an account is archived by the Main Admin in Users, and invoices stay
//    (business records are kept for accounting)
import { FieldValue } from "firebase-admin/firestore";

// Change this (and the date at the top of web/src/pages/public/PrivacyPolicy.jsx) whenever the policy text changes.
// Customers are then asked to accept it again.
export const POLICY_VERSION = "2026-12-30";
export const REQUEST_TYPES = ["copy", "correction", "deletion"];
export const REPLY_WITHIN_DAYS = 14; // our own target, shown on the page

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const clean = (value) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const addDays = (isoDay, days) => {
  const date = new Date(`${isoDay}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const isoOf = (value) => (value && typeof value.toDate === "function" ? value.toDate().toISOString() : null);

// Timestamps become text; keys that point at staff or accounts (…Uid) and the photo bytes are left out
const HIDDEN_KEY = /uid$/i;
const HIDDEN_NAMES = new Set(["passwordHash", "data", "base64", "dataUrl"]);
function readable(value) {
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(readable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => !HIDDEN_KEY.test(key) && !HIDDEN_NAMES.has(key)).map(([key, item]) => [key, readable(item)])
    );
  }
  return value;
}

const LIMIT = 500;

export function createPrivacyService(db, { notifier = null, clock = () => new Date() } = {}) {
  const today = () => {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(clock());
    const get = (type) => parts.find((part) => part.type === type).value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  };

  function requireUid(user) {
    if (!user?.uid || typeof user.uid !== "string" || user.uid.includes("/")) throw httpError(401, "Sign in again");
    return user.uid;
  }

  // ---------------- consent ----------------

  async function getConsent(user) {
    const uid = requireUid(user);
    const doc = await db.collection("privacyConsents").doc(uid).get();
    const saved = doc.exists ? doc.data() : null;
    const accepted = Boolean(saved?.acceptedAt);
    return {
      policyVersion: POLICY_VERSION,
      acceptedVersion: saved?.policyVersion ?? null,
      acceptedAt: isoOf(saved?.acceptedAt),
      // customers are asked to accept; the page decides who is asked (staff are not)
      needsAccept: !accepted || saved.policyVersion !== POLICY_VERSION,
    };
  }

  // input: { accept: true }. Accepting the same version twice changes nothing.
  async function saveConsent(user, input = {}) {
    const uid = requireUid(user);
    if (input.accept !== true) throw httpError(400, "To accept the privacy policy, send accept: true");

    const ref = db.collection("privacyConsents").doc(uid);
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      const before = doc.exists ? doc.data() : {};
      if (before.policyVersion === POLICY_VERSION && before.acceptedAt) return; // already accepted
      const history = [...(before.history || []), { at: clock().toISOString(), accepted: POLICY_VERSION }].slice(-20);
      tx.set(ref, {
        uid,
        policyVersion: POLICY_VERSION,
        acceptedAt: FieldValue.serverTimestamp(),
        history,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return getConsent(user);
  }

  // ---------------- my data ----------------

  async function rows(collection, field, value, { skip } = {}) {
    if (!value) return [];
    const snap = await db.collection(collection).where(field, "==", value).get();
    return snap.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((row) => !(skip && skip(row)))
      .slice(0, LIMIT)
      .map(readable);
  }

  async function exportMyData(user) {
    const uid = requireUid(user);
    const userDoc = await db.collection("users").doc(uid).get();
    if (!userDoc.exists) throw httpError(404, "Account not found");
    const account = userDoc.data();

    const data = {
      exportedAt: clock().toISOString(),
      note: "This file holds the personal data PCI Colombo keeps about you in this system. Photos you uploaded are not included; ask us if you want them.",
      account: readable({ email: account.email, displayName: account.displayName ?? null, role: account.role, status: account.status, createdAt: account.createdAt ?? null }),
      consent: await getConsent(user),
      notifications: await rows("notifications", "uid", uid),
      privacyRequests: await rows("privacyRequests", "uid", uid),
    };

    if (account.role === "customer" && account.customerId) {
      const customerId = account.customerId;
      const profile = await db.collection("customers").doc(customerId).get();
      const mine = profile.exists ? profile.data() : null;
      // the whole profile the customer fills in (type, organization, contact person, phones, how to reach them)
      data.customer = mine
        ? readable({
            displayName: mine.displayName,
            customerType: mine.customerType ?? "individual",
            organizationName: mine.organizationName ?? "",
            contactPerson: mine.contactPerson ?? "",
            contactNumber: mine.contactNumber ?? null,
            alternateNumber: mine.alternateNumber ?? "",
            preferredContactMethod: mine.preferredContactMethod ?? "phone",
            status: mine.status,
          })
        : null;
      data.serviceLocations = await rows("serviceLocations", "customerId", customerId);
      data.serviceRequests = await rows("serviceRequests", "customerId", customerId);
      data.inspections = await rows("siteInspections", "customerId", customerId);
      data.treatmentPlans = await rows("treatmentProposals", "customerId", customerId);
      // every "I agree / I decline" answer the customer gave on a treatment plan (who, when, which version)
      data.treatmentConsents = await rows("treatmentConsents", "customerId", customerId);
      data.quotations = await rows("quotations", "customerId", customerId);
      data.invoices = await rows("invoices", "customerId", customerId, { skip: (row) => row.status === "void" });
      data.reviews = await rows("feedbacks", "customerId", customerId);
    }
    if (account.role === "employee" && account.employeeId) {
      const profile = await db.collection("employees").doc(account.employeeId).get();
      data.employee = profile.exists ? readable({ fullName: profile.data().fullName, employeeCode: profile.data().employeeCode ?? null, status: profile.data().status }) : null;
      data.leaveRequests = await rows("leaveRequests", "employeeId", account.employeeId);
    }
    return data;
  }

  // ---------------- requests ----------------

  const shown = (id, row) => ({
    id,
    type: row.type,
    note: row.note || "",
    status: row.status,
    response: row.response || null,
    createdAt: isoOf(row.createdAt),
    dueBy: row.dueBy,
    decidedAt: isoOf(row.decidedAt),
  });
  const byNewest = (a, b) => (b.createdAt || "").localeCompare(a.createdAt || "");

  async function listMine(user) {
    const uid = requireUid(user);
    const snap = await db.collection("privacyRequests").where("uid", "==", uid).get();
    return snap.docs.map((doc) => shown(doc.id, doc.data())).sort(byNewest);
  }

  async function createRequest(user, input = {}) {
    const uid = requireUid(user);
    const type = typeof input.type === "string" ? input.type : "";
    if (!REQUEST_TYPES.includes(type)) throw httpError(400, "Choose what you need: a copy of your data, a correction, or deleting your account");
    const note = clean(input.note);
    if (note.length > 500) throw httpError(400, "Your message can be 500 characters at most");
    if (type !== "copy" && note.length < 5) throw httpError(400, "Please tell us what to correct or delete (at least 5 characters)");

    const open = await db.collection("privacyRequests").where("uid", "==", uid).where("status", "==", "open").get();
    if (open.docs.some((doc) => doc.data().type === type)) throw httpError(409, "You already have an open request of this kind. We will answer it soon.");

    const profile = (await db.collection("users").doc(uid).get()).data() || {};
    const created = today();
    const ref = db.collection("privacyRequests").doc();
    await ref.set({
      uid,
      email: user.email || profile.email || null,
      name: profile.displayName || null,
      role: user.role || profile.role || null,
      customerId: profile.customerId ?? null,
      type,
      note,
      status: "open",
      response: null,
      dueBy: addDays(created, REPLY_WITHIN_DAYS),
      createdAt: FieldValue.serverTimestamp(),
    });

    if (notifier) {
      await notifier.notifyRole("main_admin", {
        type: "privacy_request",
        title: "New privacy request",
        message: `${profile.displayName || user.email || "Someone"} sent a privacy request (${LABEL[type]}). Please answer by ${addDays(created, REPLY_WITHIN_DAYS)}.`,
        link: "/main-admin/privacy-requests",
      });
    }
    return (await listMine(user)).find((row) => row.id === ref.id);
  }

  // ---------------- Main Admin ----------------

  async function listAll({ status } = {}) {
    const snap = await db.collection("privacyRequests").get();
    const day = today();
    return snap.docs
      .map((doc) => ({ ...shown(doc.id, doc.data()), email: doc.data().email, name: doc.data().name, role: doc.data().role }))
      .filter((row) => !status || row.status === status)
      .map((row) => ({ ...row, late: row.status === "open" && row.dueBy < day }))
      .sort(byNewest);
  }

  async function decide(id, input = {}, admin = {}) {
    if (!id || typeof id !== "string" || id.includes("/")) throw httpError(404, "Request not found");
    const status = input.status;
    if (status !== "completed" && status !== "rejected") throw httpError(400, "Choose completed or rejected");
    const response = clean(input.response);
    if (response.length > 500) throw httpError(400, "Your answer can be 500 characters at most");
    if (response.length < 3) throw httpError(400, "Write a short answer for the person (at least 3 characters)");

    const ref = db.collection("privacyRequests").doc(id);
    let request;
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) throw httpError(404, "Request not found");
      request = doc.data();
      if (request.status !== "open") throw httpError(409, "This request was already answered");
      tx.update(ref, { status, response, decidedAt: FieldValue.serverTimestamp(), decidedByUid: admin.uid ?? null });
    });

    if (notifier && request.uid) {
      await notifier.notify({
        uid: request.uid,
        type: "privacy_answer",
        title: status === "completed" ? "Your privacy request is done" : "About your privacy request",
        message: `${LABEL[request.type]}: ${response}`,
        link: "/my-privacy",
        email: true,
      });
    }
    return (await listAll()).find((row) => row.id === id);
  }

  return { getConsent, saveConsent, exportMyData, listMine, createRequest, listAll, decide };
}

const LABEL = { copy: "copy of my data", correction: "correction", deletion: "delete my account" };
