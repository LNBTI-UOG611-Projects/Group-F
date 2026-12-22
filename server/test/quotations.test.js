// Owner: Sunera (Sub Admin). Tests for quotations (claude/quotations.md).
// Run from the server folder:  node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createFakeDb } from "../testing/fakeDb.js";
import {
  calculateQuotation,
  colomboToday,
  createQuotationsService,
  roundMoney,
} from "../src/services/quotations.service.js";

// "Now" for every test: 22 Dec 2026, 23:30 in Sri Lanka (18:00 UTC)
const NOW = new Date("2026-12-22T18:00:00Z");
const TODAY = "2026-12-22";

const line = (extra = {}) => ({
  description: "Gel bait treatment", quantity: 2, unit: "visit", unitPrice: 4000, ...extra,
});
const input = (extra = {}) => ({ lines: [line()], validUntil: "2027-01-31", ...extra });

function setup(inspectionStatus = "completed") {
  const db = createFakeDb({
    serviceRequests: { r1: { serviceCategoryId: "pest_control", status: "inspection_completed" } },
    siteInspections: {
      i1: { requestId: "r1", customerId: "c1", locationId: "l1", status: inspectionStatus },
    },
    customers: { c1: { displayName: "Example Customer" } },
  });
  return { db, service: createQuotationsService(db, () => NOW) };
}

// ---------- Money ----------

test("works out amounts, discount, tax and total", () => {
  const q = calculateQuotation(
    input({
      lines: [line(), line({ description: "Inspection fee", quantity: 1, unitPrice: 1500 })],
      discount: 500,
      taxRate: 18,
    }),
    TODAY
  );
  assert.deepEqual(q.lines.map((l) => l.amount), [8000, 1500]);
  assert.equal(q.subtotal, 9500);
  assert.equal(q.taxAmount, 1620); // (9500 - 500) x 18%
  assert.equal(q.total, 10620);
  assert.equal(q.currency, "LKR");
});

test("rounds money to 2 decimals", () => {
  assert.equal(roundMoney(10.005), 10.01);
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  const q = calculateQuotation(input({ lines: [line({ quantity: 3, unitPrice: 33.333 })], taxRate: 7.5 }), TODAY);
  assert.equal(q.lines[0].unitPrice, 33.33);
  assert.equal(q.lines[0].amount, 100);
  assert.equal(q.taxAmount, 7.5);
});

test("a discount equal to the subtotal is allowed (total 0)", () => {
  const q = calculateQuotation(input({ discount: 8000 }), TODAY);
  assert.equal(q.total, 0);
});

test("a discount bigger than the subtotal is refused", () => {
  assert.throws(() => calculateQuotation(input({ discount: 8000.01 }), TODAY), { status: 400 });
});

test("tax must be 0 to 30 percent", () => {
  assert.equal(calculateQuotation(input({ taxRate: 0 }), TODAY).taxAmount, 0);
  assert.equal(calculateQuotation(input({ taxRate: 30 }), TODAY).taxAmount, 2400);
  assert.throws(() => calculateQuotation(input({ taxRate: 30.5 }), TODAY), { status: 400 });
  assert.throws(() => calculateQuotation(input({ taxRate: -1 }), TODAY), { status: 400 });
});

// ---------- Lines ----------

test("needs 1 to 20 lines", () => {
  assert.throws(() => calculateQuotation(input({ lines: [] }), TODAY), { status: 400 });
  const twenty = Array.from({ length: 20 }, () => line());
  assert.equal(calculateQuotation(input({ lines: twenty }), TODAY).lines.length, 20);
  assert.throws(() => calculateQuotation(input({ lines: [...twenty, line()] }), TODAY), { status: 400 });
});

test("refuses bad lines", () => {
  const bad = [
    line({ description: "x" }),
    line({ description: "y".repeat(201) }),
    line({ quantity: 0 }),
    line({ quantity: "2" }), // a number written as text
    line({ unitPrice: -1 }),
    line({ unitPrice: Number.NaN }),
  ];
  for (const l of bad) {
    assert.throws(() => calculateQuotation(input({ lines: [l] }), TODAY), { status: 400 });
  }
});

test("a free line (unit price 0) is allowed", () => {
  const q = calculateQuotation(input({ lines: [line({ unitPrice: 0 })] }), TODAY);
  assert.equal(q.total, 0);
});

// ---------- Valid until (Sri Lanka time) ----------

test("today in Sri Lanka is used, not UTC", () => {
  // 18:00 UTC on the 22nd is 23:30 on the 22nd in Colombo; 19:00 UTC is already the 23rd
  assert.equal(colomboToday(new Date("2026-12-22T18:00:00Z")), "2026-12-22");
  assert.equal(colomboToday(new Date("2026-12-22T19:00:00Z")), "2026-12-23");
});

test("valid until today is allowed, yesterday is refused", () => {
  assert.equal(calculateQuotation(input({ validUntil: TODAY }), TODAY).validUntil, TODAY);
  assert.throws(() => calculateQuotation(input({ validUntil: "2026-12-21" }), TODAY), { status: 400 });
});

test("valid until must be a real date", () => {
  for (const validUntil of ["2027-02-30", "31-01-2027", "", undefined]) {
    assert.throws(() => calculateQuotation(input({ validUntil }), TODAY), { status: 400 });
  }
});

// ---------- Saving ----------

test("creates version 1 with status sent", async () => {
  const { db, service } = setup();
  const q = await service.saveQuotation("i1", input({ notes: "  2 visits  " }), "sub-admin-uid");
  assert.equal(q.version, 1);
  assert.equal(q.status, "sent");
  assert.equal(q.total, 8000);
  assert.equal(q.notes, "2 visits");
  assert.equal(q.customerId, "c1");
  assert.equal(q.serviceCategoryId, "pest_control");
  assert.ok(db.data.quotations.i1);
});

test("only after the inspection is completed", async () => {
  for (const status of ["scheduled", "in_progress", "cancelled"]) {
    const { service } = setup(status);
    await assert.rejects(service.saveQuotation("i1", input(), "u"), { status: 409 });
  }
});

test("an unknown inspection is 404", async () => {
  const { service } = setup();
  await assert.rejects(service.saveQuotation("nope", input(), "u"), { status: 404 });
  await assert.rejects(service.getQuotation("a/b"), { status: 404 });
});

test("changing it makes version 2 and keeps the first created date", async () => {
  const { service } = setup();
  const first = await service.saveQuotation("i1", input(), "u");
  const second = await service.saveQuotation("i1", input({ discount: 1000 }), "u");
  assert.equal(second.version, 2);
  assert.equal(second.total, 7000);
  assert.equal(second.createdAt, first.createdAt);
});

test("a declined quotation can be changed, and goes back to sent", async () => {
  const { db, service } = setup();
  await service.saveQuotation("i1", input(), "u");
  db.data.quotations.i1.status = "declined"; // the customer declined
  const revised = await service.saveQuotation("i1", input({ discount: 500 }), "u");
  assert.equal(revised.status, "sent");
  assert.equal(revised.version, 2);
  assert.equal(revised.decidedAt, null);
});

test("an accepted quotation can't be changed", async () => {
  const { db, service } = setup();
  await service.saveQuotation("i1", input(), "u");
  db.data.quotations.i1.status = "accepted";
  await assert.rejects(service.saveQuotation("i1", input({ discount: 500 }), "u"), { status: 409 });
  assert.equal(db.data.quotations.i1.version, 1); // nothing was saved
});

test("notes over 1000 characters are refused", async () => {
  const { service } = setup();
  await assert.rejects(service.saveQuotation("i1", input({ notes: "n".repeat(1001) }), "u"), { status: 400 });
});

test("does not need or change a treatment plan", async () => {
  const { db, service } = setup();
  await service.saveQuotation("i1", input(), "u");
  assert.equal(db.data.treatmentProposals, undefined);
  assert.equal(db.data.serviceRequests.r1.status, "inspection_completed");
});

// ---------- Reading ----------

test("getQuotation is null before one is sent", async () => {
  const { service } = setup();
  assert.equal(await service.getQuotation("i1"), null);
});

test("the list adds the customer name, marks expired ones and filters by status", async () => {
  const { db, service } = setup();
  await service.saveQuotation("i1", input(), "u");
  db.data.quotations.old = { ...db.data.quotations.i1, validUntil: "2026-12-01", customerId: "c1" };

  const all = await service.listQuotations();
  assert.equal(all.length, 2);
  assert.equal(all[0].customerName, "Example Customer");
  assert.deepEqual(all.map((q) => q.expired).sort(), [false, true]);

  assert.equal((await service.listQuotations("accepted")).length, 0);
  await assert.rejects(service.listQuotations("maybe"), { status: 400 });
});
