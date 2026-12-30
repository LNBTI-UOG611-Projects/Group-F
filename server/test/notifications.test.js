import { test } from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb } from "../testing/memoryDb.js";
import { createNotificationsService, isInternalLink } from "../src/services/notifications.service.js";
import { createInvoicesService } from "../src/services/invoices.service.js";

const NOW = new Date("2026-12-30T06:00:00Z");
const clock = () => NOW;

function makeDb() {
  return createMemoryDb({
    users: {
      uCust: { role: "customer", customerId: "c1", email: "nimal@example.test", status: "active" },
      uCust2: { role: "customer", customerId: "c2", email: "other@example.test", status: "active" },
      uEmp: { role: "employee", employeeId: "e1", email: "kasun@example.test", status: "active" },
      uSub: { role: "sub_admin", email: "sub@example.test", status: "active" },
      uSub2: { role: "sub_admin", email: "gone@example.test", status: "archived" },
      uNoMail: { role: "customer", customerId: "c3", status: "active" },
    },
    notifications: {},
    quotations: {
      "insp-0001": { inspectionId: "insp-0001", customerId: "c1", locationId: "l", serviceCategoryId: "s", version: 1, status: "accepted", currency: "LKR",
        lines: [{ description: "Treatment", quantity: 1, unit: "visit", unitPrice: 1000, amount: 1000 }], subtotal: 1000, discount: 0, taxRate: 0, taxAmount: 0, total: 1000 },
    },
    invoices: {},
  });
}

const mailbox = () => {
  const sent = [];
  return { sent, sendEmail: async (mail) => sent.push(mail) };
};

test("a notification is saved for one person, newest first, and counted as unread", async () => {
  const s = createNotificationsService(makeDb(), { clock });
  await s.notify({ uid: "uCust", type: "invoice_created", title: "New invoice", message: "First", link: "/customer/invoices/1" });
  await s.notify({ uid: "uCust", type: "payment_received", title: "Payment received", message: "Second" });
  await s.notify({ uid: "uCust2", type: "payment_received", title: "Not yours", message: "x" });
  const mine = await s.list("uCust");
  assert.equal(mine.unread, 2);
  assert.deepEqual(mine.items.map((n) => n.message), ["Second", "First"]);
  assert.equal(mine.items[1].link, "/customer/invoices/1");
  assert.equal(mine.items[0].read, false);
  assert.ok(!("uid" in mine.items[0]), "no user ids in the reply");
  assert.equal((await s.list("uCust2")).items.length, 1);
  assert.deepEqual(await s.list("nobody"), { unread: 0, items: [] });
});

test("reading: mark one read, mark all read, and never touch another person's", async () => {
  const s = createNotificationsService(makeDb(), { clock });
  const a = await s.notify({ uid: "uCust", type: "invoice_created", title: "A", message: "a" });
  await s.notify({ uid: "uCust", type: "invoice_created", title: "B", message: "b" });
  const other = await s.notify({ uid: "uCust2", type: "invoice_created", title: "C", message: "c" });

  let result = await s.markRead("uCust", a);
  assert.equal(result.unread, 1);
  assert.equal((await s.markRead("uCust", a)).unread, 1, "reading twice changes nothing");
  await assert.rejects(s.markRead("uCust", other), (e) => e.status === 404);
  await assert.rejects(s.markRead("uCust", "nope"), (e) => e.status === 404);
  await assert.rejects(s.markRead("uCust", "a/b"), (e) => e.status === 404);
  await assert.rejects(s.markRead("", a), (e) => e.status === 401);
  assert.equal((await s.list("uCust2")).unread, 1, "the other person's is still unread");

  result = await s.markAllRead("uCust");
  assert.equal(result.unread, 0);
  assert.equal((await s.list("uCust2")).unread, 1);
});

test("notify never throws: bad input returns null and saves nothing", async () => {
  const db = makeDb();
  const s = createNotificationsService(db, { clock });
  const quiet = console.error; console.error = () => {};
  try {
    assert.equal(await s.notify({ uid: null, type: "x_y", title: "T", message: "m" }), null);
    assert.equal(await s.notify({ uid: "a/b", type: "x_y", title: "T", message: "m" }), null);
    assert.equal(await s.notify({ uid: "uCust", type: "Bad Type!", title: "T", message: "m" }), null);
    assert.equal(await s.notify({ uid: "uCust", type: "ok_type", title: "  ", message: "m" }), null);
    assert.equal(await s.notify({ uid: "uCust", type: "ok_type", title: "T", message: "m", link: "https://evil.example" }), null);
    assert.equal(await s.notify({ uid: "uCust", type: "ok_type", title: "T", message: "m", link: "//evil.example" }), null);
  } finally { console.error = quiet; }
  assert.equal((await s.list("uCust")).items.length, 0);
  assert.equal(isInternalLink("/customer/invoices/x"), true);
  assert.equal(isInternalLink("javascript:alert(1)"), false);
});

test("long text is cut, and a broken email never breaks the notification", async () => {
  const s = createNotificationsService(makeDb(), { clock, sendEmail: async () => { throw new Error("smtp down"); } });
  const quiet = console.error; console.error = () => {};
  let id;
  try { id = await s.notify({ uid: "uCust", type: "ok_type", title: "T".repeat(500), message: "m".repeat(900), email: true }); } finally { console.error = quiet; }
  assert.ok(id, "saved although the email failed");
  const [item] = (await s.list("uCust")).items;
  assert.equal(item.title.length, 100);
  assert.equal(item.message.length, 300);
});

test("email copy: only when asked, only with an address", async () => {
  const mail = mailbox();
  const s = createNotificationsService(makeDb(), { clock, sendEmail: mail.sendEmail });
  await s.notify({ uid: "uCust", type: "ok_type", title: "No email", message: "m" });
  assert.equal(mail.sent.length, 0);
  await s.notify({ uid: "uCust", type: "ok_type", title: "With email", message: "Hello", link: "/customer/invoices/1", email: true });
  assert.equal(mail.sent.length, 1);
  assert.equal(mail.sent[0].to, "nimal@example.test");
  assert.equal(mail.sent[0].subject, "PCI Colombo: With email");
  await s.notify({ uid: "uNoMail", type: "ok_type", title: "x", message: "m", email: true });
  assert.equal(mail.sent.length, 1, "no address, no email, but the bell still gets it");
  assert.equal((await s.list("uNoMail")).items.length, 1);
});

test("finding people: customer, employee and every active user of a role", async () => {
  const s = createNotificationsService(makeDb(), { clock });
  assert.equal(await s.uidForCustomer("c1"), "uCust");
  assert.equal(await s.uidForEmployee("e1"), "uEmp");
  assert.equal(await s.uidForCustomer("missing"), null);
  assert.equal(await s.uidForCustomer(""), null);
  assert.deepEqual(await s.uidsForRole("sub_admin"), ["uSub"], "archived accounts are skipped");

  await s.notifyRole("sub_admin", { type: "ok_type", title: "Hello staff", message: "m" });
  assert.equal((await s.list("uSub")).items.length, 1);
  assert.equal((await s.list("uSub2")).items.length, 0);
  await s.notifyEmployee("e1", { type: "leave_approved", title: "Leave approved", message: "m" });
  assert.equal((await s.list("uEmp")).items.length, 1);
  assert.equal(await s.notifyCustomer("missing", { type: "ok_type", title: "x", message: "m" }), null);
});

test("invoices tell the customer: new invoice, then each payment (bell and email)", async () => {
  const mail = mailbox();
  const db = makeDb();
  const notifier = createNotificationsService(db, { clock, sendEmail: mail.sendEmail });
  const invoices = createInvoicesService(db, clock, notifier);

  await invoices.createInvoice("insp-0001", {}, { uid: "staff" });
  let list = (await notifier.list("uCust")).items;
  assert.equal(list.length, 1);
  assert.equal(list[0].type, "invoice_created");
  assert.match(list[0].message, /LKR 1,000\.00/);
  assert.match(list[0].message, /due on 13 Jan 2027/);
  assert.equal(list[0].link, "/customer/invoices/insp-0001");

  await invoices.recordPayment("insp-0001", { amount: 400, method: "cash", paidOn: "2026-12-30" }, { uid: "staff" });
  await invoices.recordPayment("insp-0001", { amount: 600, method: "cash", paidOn: "2026-12-30" }, { uid: "staff" });
  list = (await notifier.list("uCust")).items;
  assert.deepEqual(list.map((n) => n.type), ["payment_received", "payment_received", "invoice_created"]);
  assert.match(list[1].message, /Balance to pay: LKR 600\.00/);
  assert.match(list[0].message, /fully paid/);
  assert.equal(mail.sent.length, 3);
  assert.equal((await notifier.list("uCust2")).items.length, 0, "nobody else is told");

  // a refused payment sends nothing
  await assert.rejects(invoices.recordPayment("insp-0001", { amount: 1, method: "cash", paidOn: "2026-12-30" }, {}), (e) => e.status === 409);
  assert.equal((await notifier.list("uCust")).items.length, 3);
});

test("a failing notifier never breaks invoicing", async () => {
  const db = makeDb();
  const broken = createNotificationsService({ ...db, collection: () => { throw new Error("db down"); } }, { clock });
  const invoices = createInvoicesService(db, clock, broken);
  const quiet = console.error; console.error = () => {};
  try {
    const invoice = await invoices.createInvoice("insp-0001", {}, { uid: "staff" });
    assert.equal(invoice.total, 1000);
  } finally { console.error = quiet; }
});
