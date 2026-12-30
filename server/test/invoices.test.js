import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb } from "../testing/memoryDb.js";
import { createInvoicesService, paymentTotals, addDays, invoiceNumber } from "../src/services/invoices.service.js";

const NOW = new Date("2026-12-30T06:00:00Z"); // 30 Dec, 11:30 in Sri Lanka
const clock = () => NOW;
const staff = { uid: "staff1" };

function quotation(overrides = {}) {
  return {
    inspectionId: "insp-0001", requestId: "req1", customerId: "c1", locationId: "loc1", serviceCategoryId: "pest_control",
    version: 2, status: "accepted", currency: "LKR",
    lines: [{ description: "General treatment", quantity: 1, unit: "visit", unitPrice: 10000, amount: 10000 }],
    subtotal: 10000, discount: 500, taxRate: 10, taxAmount: 950, total: 10450,
    ...overrides,
  };
}

function makeDb(extra = {}) {
  return createMemoryDb({
    quotations: {
      "insp-0001": quotation(),
      "insp-0002": quotation({ inspectionId: "insp-0002", customerId: "c2", total: 2000 }),
      "insp-0003": quotation({ inspectionId: "insp-0003", status: "sent" }),
      "insp-0004": quotation({ inspectionId: "insp-0004", status: "declined" }),
    },
    invoices: {},
    customers: { c1: { displayName: "Nimal Perera", contactNumber: "0771234567" }, c2: { displayName: "Other Customer" } },
    serviceLocations: { loc1: { name: "Home", addressLine1: "12 Lake Road", city: "Colombo" } },
    serviceCategories: { pest_control: { name: "Pest Control" } },
    settings: { company: { hotline: "0112 000 000", email: "info@example.test" } },
    ...extra,
  });
}

const rejects = (promise, status, text) =>
  assert.rejects(promise, (e) => e.status === status && (!text || e.message.includes(text)));

test("helpers: totals are rounded, dates add up, numbers look right", () => {
  assert.deepEqual(paymentTotals(0.3, [{ amount: 0.1 }, { amount: 0.2 }]), { amountPaid: 0.3, balance: 0, status: "paid" });
  assert.deepEqual(paymentTotals(100, []), { amountPaid: 0, balance: 100, status: "unpaid" });
  assert.equal(paymentTotals(100, [{ amount: 40 }]).status, "partially_paid");
  assert.equal(addDays("2026-12-30", 14), "2027-01-13");
  assert.equal(invoiceNumber("abc-insp-0001", "2026-12-30"), "INV-20261230-0001");
});

test("an invoice copies the accepted quotation and nobody types a price", async () => {
  const s = createInvoicesService(makeDb(), clock);
  const invoice = await s.createInvoice("insp-0001", { total: 1, lines: [], dueDate: "2027-01-05", notes: " thanks " }, staff);
  assert.equal(invoice.total, 10450);
  assert.equal(invoice.subtotal, 10000);
  assert.equal(invoice.lines.length, 1);
  assert.equal(invoice.balance, 10450);
  assert.equal(invoice.status, "unpaid");
  assert.equal(invoice.issueDate, "2026-12-30");
  assert.equal(invoice.dueDate, "2027-01-05");
  assert.equal(invoice.notes, "thanks");
  assert.equal(invoice.invoiceNumber, "INV-20261230-0001");
  assert.equal(invoice.customer.name, "Nimal Perera");
  assert.equal(invoice.company.hotline, "0112 000 000");
  assert.ok(!JSON.stringify(invoice).includes("staff1"), "no user ids in the reply");
});

test("default due date is 14 days; invoices need an accepted quotation and are made once", async () => {
  const s = createInvoicesService(makeDb(), clock);
  assert.equal((await s.createInvoice("insp-0001", {}, staff)).dueDate, "2027-01-13");
  await rejects(s.createInvoice("insp-0001", {}, staff), 409, "already exists");
  await rejects(s.createInvoice("insp-0003", {}, staff), 409, "not accepted");
  await rejects(s.createInvoice("insp-0004", {}, staff), 409, "not accepted");
  await rejects(s.createInvoice("nope", {}, staff), 404);
  await rejects(s.createInvoice("a/b", {}, staff), 404);
  await rejects(s.createInvoice("insp-0002", { dueDate: "2026-12-01" }, staff), 400, "past");
  await rejects(s.createInvoice("insp-0002", { dueDate: "2026-02-30" }, staff), 400, "date");
  await rejects(s.createInvoice("insp-0002", { notes: "x".repeat(501) }, staff), 400, "500");
});

test("payments: partial, then full; too much, bad input and future dates are refused", async () => {
  const s = createInvoicesService(makeDb(), clock);
  await s.createInvoice("insp-0001", {}, staff);
  const pay = (input) => s.recordPayment("insp-0001", input, staff);

  let invoice = await pay({ amount: 4000.005, method: "cash", paidOn: "2026-12-30", reference: "R1" });
  assert.equal(invoice.amountPaid, 4000.01);
  assert.equal(invoice.status, "partially_paid");
  assert.equal(invoice.payments.length, 1);
  assert.equal(invoice.payments[0].id, "p1");

  await rejects(pay({ amount: 99999, method: "cash", paidOn: "2026-12-30" }), 400, "more than the balance");
  await rejects(pay({ amount: 0, method: "cash", paidOn: "2026-12-30" }), 400);
  await rejects(pay({ amount: -5, method: "cash", paidOn: "2026-12-30" }), 400);
  await rejects(pay({ amount: "100", method: "cash", paidOn: "2026-12-30" }), 400);
  await rejects(pay({ amount: 100, method: "bitcoin", paidOn: "2026-12-30" }), 400, "how the customer paid");
  await rejects(pay({ amount: 100, method: "cash", paidOn: "2026-12-31" }), 400, "future");
  await rejects(pay({ amount: 100, method: "cash", paidOn: "30/12/2026" }), 400);
  await rejects(pay({ amount: 100, method: "cash", paidOn: "2026-12-30", reference: "x".repeat(101) }), 400);

  invoice = await pay({ amount: invoice.balance, method: "bank_transfer", paidOn: "2026-12-30" });
  assert.equal(invoice.status, "paid");
  assert.equal(invoice.balance, 0);
  assert.equal(invoice.amountPaid, 10450);
  await rejects(pay({ amount: 1, method: "cash", paidOn: "2026-12-30" }), 409, "fully paid");
  await rejects(s.recordPayment("missing", { amount: 1, method: "cash", paidOn: "2026-12-30" }, staff), 404);
});

test("void: only without payments, with a reason, and never twice", async () => {
  const s = createInvoicesService(makeDb(), clock);
  await s.createInvoice("insp-0001", {}, staff);
  await s.createInvoice("insp-0002", {}, staff);
  await rejects(s.voidInvoice("insp-0001", {}, staff), 400, "reason");
  await rejects(s.voidInvoice("insp-0001", { reason: "ab" }, staff), 400);
  const voided = await s.voidInvoice("insp-0001", { reason: "Quotation was wrong" }, staff);
  assert.equal(voided.status, "void");
  assert.equal(voided.voidReason, "Quotation was wrong");
  await rejects(s.voidInvoice("insp-0001", { reason: "again again" }, staff), 409, "already");
  await rejects(s.recordPayment("insp-0001", { amount: 1, method: "cash", paidOn: "2026-12-30" }, staff), 409, "voided");

  await s.recordPayment("insp-0002", { amount: 100, method: "cash", paidOn: "2026-12-30" }, staff);
  await rejects(s.voidInvoice("insp-0002", { reason: "mistake here" }, staff), 409, "Payments were recorded");
});

test("lists: newest first, status filter, overdue is worked out, billable shows only un-invoiced accepted jobs", async () => {
  let current = NOW;
  const s = createInvoicesService(makeDb(), () => current);
  assert.deepEqual((await s.listBillable()).map((b) => b.inspectionId).sort(), ["insp-0001", "insp-0002"]);

  await s.createInvoice("insp-0001", { dueDate: "2027-01-02" }, staff);
  assert.deepEqual((await s.listBillable()).map((b) => b.inspectionId), ["insp-0002"]);
  assert.equal((await s.listBillable())[0].customerName, "Other Customer");

  let rows = await s.listInvoices();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].overdue, false);
  assert.equal(rows[0].customerName, "Nimal Perera");
  assert.equal(rows[0].serviceName, "Pest Control");

  current = new Date("2027-01-05T06:00:00Z"); // after the due date
  rows = await s.listInvoices();
  assert.equal(rows[0].overdue, true);
  assert.equal((await s.listInvoices({}, { status: "overdue" })).length, 1);
  assert.equal((await s.listInvoices({}, { status: "paid" })).length, 0);
  assert.equal((await s.listInvoices({}, { status: "unpaid" })).length, 1);

  await s.recordPayment("insp-0001", { amount: 10450, method: "card_machine", paidOn: "2027-01-05" }, staff);
  assert.equal((await s.listInvoices({}, { status: "overdue" })).length, 0, "paid invoices are never overdue");
});

test("a customer sees only their own invoices; a profile without a customer id sees nothing", async () => {
  const s = createInvoicesService(makeDb(), clock);
  await s.createInvoice("insp-0001", {}, staff);
  await s.createInvoice("insp-0002", {}, staff);

  assert.deepEqual((await s.listInvoices({ customerId: "c1" })).map((r) => r.inspectionId), ["insp-0001"]);
  assert.equal((await s.getInvoice("insp-0001", { customerId: "c1" })).total, 10450);
  await rejects(s.getInvoice("insp-0002", { customerId: "c1" }), 404);
  assert.deepEqual(await s.listInvoices({ customerId: null }), []);
  assert.deepEqual(await s.listInvoices({ customerId: undefined }), []);
  await rejects(s.getInvoice("insp-0001", { customerId: "" }), 404);

  await s.voidInvoice("insp-0001", { reason: "wrong job" }, staff);
  assert.deepEqual(await s.listInvoices({ customerId: "c1" }), [], "customers never see a voided invoice");
  await rejects(s.getInvoice("insp-0001", { customerId: "c1" }), 404);
  assert.equal((await s.getInvoice("insp-0001")).status, "void");
});

test("after a void the job can be invoiced again (revision 2), and the voided one is kept", async () => {
  const db = makeDb();
  const s = createInvoicesService(db, clock);
  await s.createInvoice("insp-0001", {}, staff);
  await rejects(s.createInvoice("insp-0001", {}, staff), 409, "already exists");
  await s.voidInvoice("insp-0001", { reason: "wrong due date" }, staff);
  assert.ok((await s.listBillable()).some((row) => row.inspectionId === "insp-0001"), "ready to invoice again");

  const again = await s.createInvoice("insp-0001", { dueDate: "2027-02-01" }, staff);
  assert.equal(again.status, "unpaid");
  assert.equal(again.dueDate, "2027-02-01");
  assert.equal(again.invoiceNumber, "INV-20261230-0001-R2");
  assert.equal(again.voidReason, null);
  assert.ok(!(await s.listBillable()).some((row) => row.inspectionId === "insp-0001"));
  const kept = db._data?.invoicesVoided?.["insp-0001-r1"];
  assert.equal(kept?.status, "void");
  assert.equal(kept?.voidReason, "wrong due date");

  await rejects(s.createInvoice("insp-0001", {}, staff), 409, "already exists");
  assert.equal((await s.financeSummary()).invoicedCount, 1, "the voided one is not counted");
});

test("money summary: invoiced, collected by method, outstanding and overdue", async () => {
  let current = NOW;
  const s = createInvoicesService(makeDb(), () => current);
  await s.createInvoice("insp-0001", { dueDate: "2027-01-02" }, staff); // 10450
  await s.createInvoice("insp-0002", { dueDate: "2027-02-01" }, staff); // 2000
  await s.recordPayment("insp-0001", { amount: 5000, method: "cash", paidOn: "2026-12-30" }, staff);
  await s.recordPayment("insp-0002", { amount: 500, method: "bank_transfer", paidOn: "2026-12-29" }, staff);

  current = new Date("2027-01-05T06:00:00Z");
  const all = await s.financeSummary();
  assert.equal(all.invoiced, 12450);
  assert.equal(all.invoicedCount, 2);
  assert.equal(all.collected, 5500);
  assert.equal(all.collectedByMethod.cash, 5000);
  assert.equal(all.collectedByMethod.bank_transfer, 500);
  assert.equal(all.outstanding, 6950);
  assert.equal(all.outstandingCount, 2);
  assert.equal(all.overdue, 5450, "only the first invoice is past its due date");
  assert.equal(all.overdueCount, 1);

  const range = await s.financeSummary({ from: "2026-12-30", to: "2026-12-30" });
  assert.equal(range.collected, 5000);
  assert.equal(range.invoicedCount, 2);
  assert.equal(range.outstanding, 6950, "outstanding is always as of today");
});
