import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb, ts } from "../testing/memoryDb.js";
import { createPrivacyService, POLICY_VERSION } from "../src/services/privacy.service.js";
import { createNotificationsService } from "../src/services/notifications.service.js";

const NOW = new Date("2026-12-30T06:00:00Z");
const clock = () => NOW;
const cust = { uid: "uCust", email: "nimal@example.test", role: "customer" };
const cust2 = { uid: "uCust2", email: "other@example.test", role: "customer" };
const emp = { uid: "uEmp", email: "kasun@example.test", role: "employee" };
const admin = { uid: "uAdmin", email: "admin@example.test", role: "main_admin" };

async function rejects(promise, status, text) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.status, status, error.message);
    if (text) assert.match(error.message, new RegExp(text, "i"));
    return true;
  });
}

function makeDb() {
  return createMemoryDb({
    users: {
      uCust: { email: "nimal@example.test", displayName: "Nimal Perera", role: "customer", customerId: "c1", status: "active", createdAt: ts("2026-12-01T00:00:00Z") },
      uCust2: { email: "other@example.test", displayName: "Other Person", role: "customer", customerId: "c2", status: "active" },
      uEmp: { email: "kasun@example.test", displayName: "Kasun", role: "employee", employeeId: "e1", status: "active" },
      uAdmin: { email: "admin@example.test", role: "main_admin", status: "active" },
    },
    customers: { c1: { userUid: "uCust", displayName: "Nimal Perera", contactNumber: "0771234567", status: "active", customerType: "organization", organizationName: "Lanka Foods", contactPerson: "Mr Fernando", alternateNumber: "0112345678", preferredContactMethod: "whatsapp" } },
    treatmentConsents: {
      tc1: { customerId: "c1", proposalId: "in1", proposalVersion: 2, decision: "accepted", decidedByUid: "uCust", decidedAt: ts("2026-12-05T00:00:00Z") },
      tc2: { customerId: "c2", proposalId: "in9", decision: "declined", decidedByUid: "uCust2" },
    },
    employees: { e1: { userUid: "uEmp", fullName: "Kasun Silva", employeeCode: "E-001", status: "active" } },
    serviceLocations: {
      l1: { customerId: "c1", name: "Home", addressLine1: "12 Main Road", city: "Colombo", createdByUid: "uCust" },
      l2: { customerId: "c2", name: "Someone else", addressLine1: "99 Secret Lane" },
    },
    serviceRequests: { r1: { customerId: "c1", description: "Cockroaches", status: "pending", createdAt: ts("2026-12-02T00:00:00Z"), assignedByUid: "uSub" } },
    invoices: {
      i1: { customerId: "c1", invoiceNumber: "INV-1", total: 1000, status: "unpaid", createdByUid: "uStaff", payments: [{ id: "p1", amount: 10, recordedByUid: "uStaff" }] },
      i2: { customerId: "c1", invoiceNumber: "INV-2", total: 500, status: "void" },
    },
    serviceRequestPhotos: { ph1: { customerId: "c1", requestId: "r1", data: "AAAABASE64" } },
    leaveRequests: { lv1: { employeeId: "e1", reason: "Family event", status: "pending" } },
    notifications: {},
  });
}

test("consent: nothing accepted at first, accepting records the version, a new policy asks again", async () => {
  const db = makeDb();
  const s = createPrivacyService(db, { clock });
  const first = await s.getConsent(cust);
  assert.equal(first.needsAccept, true);
  assert.equal(first.policyVersion, POLICY_VERSION);

  const done = await s.saveConsent(cust, { accept: true });
  assert.equal(done.needsAccept, false);
  assert.equal(done.acceptedVersion, POLICY_VERSION);
  assert.ok(done.acceptedAt);

  // accepting again changes nothing and adds nothing to the history
  await s.saveConsent(cust, { accept: true });
  assert.equal(db._data.privacyConsents.uCust.history.length, 1);

  // an older version means "ask again"
  db._data.privacyConsents.uCust.policyVersion = "2020-01-01";
  assert.equal((await s.getConsent(cust)).needsAccept, true);

  // nobody else is affected
  assert.equal((await s.getConsent(cust2)).needsAccept, true);
});

test("consent: bad input is refused", async () => {
  const s = createPrivacyService(makeDb(), { clock });
  await rejects(s.saveConsent(cust, {}), 400, "accept: true");
  await rejects(s.saveConsent(cust, { accept: false }), 400, "accept: true");
  await rejects(s.saveConsent(cust, { accept: "yes" }), 400);
  await rejects(s.saveConsent({}, { accept: true }), 401);
  await rejects(s.getConsent({ uid: "a/b" }), 401);
});

test("my data: a customer gets only their own records, with no staff ids, no photo bytes and no voided invoices", async () => {
  const s = createPrivacyService(makeDb(), { clock });
  const data = await s.exportMyData(cust);
  assert.equal(data.account.email, "nimal@example.test");
  assert.equal(data.account.createdAt, "2026-12-01T00:00:00.000Z");
  assert.equal(data.customer.contactNumber, "0771234567");
  // the newer profile fields are in the download too
  assert.equal(data.customer.customerType, "organization");
  assert.equal(data.customer.organizationName, "Lanka Foods");
  assert.equal(data.customer.contactPerson, "Mr Fernando");
  assert.equal(data.customer.alternateNumber, "0112345678");
  assert.equal(data.customer.preferredContactMethod, "whatsapp");
  // my own treatment answers are there (without the account id), other customers' are not
  assert.deepEqual(data.treatmentConsents.map((row) => row.decision), ["accepted"]);
  assert.equal(data.treatmentConsents[0].decidedAt, "2026-12-05T00:00:00.000Z");
  assert.deepEqual(data.serviceLocations.map((row) => row.name), ["Home"]);
  assert.deepEqual(data.serviceRequests.map((row) => row.description), ["Cockroaches"]);
  assert.deepEqual(data.invoices.map((row) => row.invoiceNumber), ["INV-1"]);
  const text = JSON.stringify(data);
  for (const secret of ["uStaff", "uSub", "createdByUid", "assignedByUid", "recordedByUid", "decidedByUid", "in9", "Secret Lane", "Someone else", "AAAABASE64", "INV-2"]) {
    assert.ok(!text.includes(secret), `must not contain ${secret}`);
  }
  assert.ok(data.note.includes("Photos"));
});

test("my data: an employee gets their own record and leave, a customer's data never appears", async () => {
  const s = createPrivacyService(makeDb(), { clock });
  const data = await s.exportMyData(emp);
  assert.equal(data.employee.fullName, "Kasun Silva");
  assert.deepEqual(data.leaveRequests.map((row) => row.reason), ["Family event"]);
  assert.ok(!("serviceLocations" in data));
  assert.ok(!JSON.stringify(data).includes("Nimal"));
  const adminData = await s.exportMyData(admin);
  assert.deepEqual(Object.keys(adminData).sort(), ["account", "consent", "exportedAt", "note", "notifications", "privacyRequests"]);
  await rejects(s.exportMyData({ uid: "ghost" }), 404);
});

test("requests: one open request per type, corrections need a message, and only mine are listed", async () => {
  const db = makeDb();
  const mail = createNotificationsService(db, { clock });
  await db.collection("users").doc("uAdmin2").set({ role: "main_admin", status: "active", email: "a2@example.test" });
  const s = createPrivacyService(db, { clock, notifier: mail });

  const copy = await s.createRequest(cust, { type: "copy" });
  assert.equal(copy.status, "open");
  assert.equal(copy.dueBy, "2027-01-13", "our own 14-day target");
  await rejects(s.createRequest(cust, { type: "copy" }), 409, "already have an open");
  await rejects(s.createRequest(cust, { type: "deletion", note: "" }), 400, "at least 5");
  await rejects(s.createRequest(cust, { type: "correction", note: "x".repeat(501) }), 400, "500");
  await rejects(s.createRequest(cust, { type: "erase-everything" }), 400, "Choose what you need");
  const deletion = await s.createRequest(cust, { type: "deletion", note: "Please close my account" });
  assert.equal(deletion.type, "deletion");

  assert.equal((await s.listMine(cust)).length, 2);
  assert.deepEqual(await s.listMine(cust2), []);
  assert.ok(!JSON.stringify(await s.listMine(cust)).includes("uCust"), "no user ids in the reply");

  // every Main Admin hears about it
  const bell = await mail.list("uAdmin");
  assert.equal(bell.items.length, 2);
  assert.equal(bell.items[0].link, "/main-admin/privacy-requests");
});

test("Main Admin: sees everything, answers once, a reason is required, and the person is told", async () => {
  const db = makeDb();
  const mail = createNotificationsService(db, { clock });
  const s = createPrivacyService(db, { clock, notifier: mail });
  const request = await s.createRequest(cust, { type: "correction", note: "My phone number is 0779999999" });

  const all = await s.listAll();
  assert.equal(all.length, 1);
  assert.equal(all[0].email, "nimal@example.test");
  assert.equal(all[0].late, false);

  await rejects(s.decide(request.id, { status: "completed" }, admin), 400, "short answer");
  await rejects(s.decide(request.id, { status: "maybe", response: "later" }, admin), 400);
  await rejects(s.decide("nope", { status: "completed", response: "done done" }, admin), 404);
  const done = await s.decide(request.id, { status: "completed", response: "Your number is updated." }, admin);
  assert.equal(done.status, "completed");
  assert.equal(done.response, "Your number is updated.");
  await rejects(s.decide(request.id, { status: "rejected", response: "again again" }, admin), 409, "already answered");

  const bell = await mail.list("uCust");
  assert.equal(bell.items[0].title, "Your privacy request is done");
  assert.equal(bell.items[0].link, "/my-privacy");
  assert.deepEqual((await s.listAll({ status: "open" })), []);
  assert.equal((await s.listAll({ status: "completed" })).length, 1);

  // a new request of the same kind is allowed again once the old one is answered
  await s.createRequest(cust, { type: "correction", note: "Another correction" });
});

test("Main Admin: an open request past its target date is marked late", async () => {
  const db = makeDb();
  const s = createPrivacyService(db, { clock });
  await s.createRequest(cust, { type: "copy" });
  const later = createPrivacyService(db, { clock: () => new Date("2027-02-01T06:00:00Z") });
  assert.equal((await later.listAll())[0].late, true);
});
