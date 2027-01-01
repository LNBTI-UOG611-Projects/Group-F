// Owner: Yasasmi (Leader). Invoices and payment records (see claude/invoices-payments.md).
//
// invoices/{inspectionId}: one invoice per accepted quotation (same id as the inspection).
//   inspectionId, requestId, customerId, locationId, serviceCategoryId, quotationVersion,
//   invoiceNumber ("INV-20261230-0001"), issueDate, dueDate ("YYYY-MM-DD", Sri Lanka time), notes,
//   lines, subtotal, discount, taxRate, taxAmount, total, currency   <- COPIED from the accepted quotation
//   payments: [{ id, amount, method, paidOn, reference, recordedByUid, recordedAt }]
//   amountPaid, balance, status: "unpaid" | "partially_paid" | "paid" | "void"
//   voidReason, voidedAt, createdByUid, createdAt, updatedAt
//
// Rules the server enforces (the page cannot bypass them):
//  - an invoice exists only for a quotation the customer ACCEPTED, and only once
//  - amounts are copied from the quotation, nobody types a price here
//  - a payment must be more than 0 and not more than the balance; money is rounded to 2 decimals
//  - payments and invoices are never deleted; an unpaid invoice can be voided with a reason
//  - "overdue" is not stored: it is worked out (due date passed and not paid) every time
// No online payment gateway: staff record cash, bank transfer, card machine or cheque payments.
import { FieldValue } from "firebase-admin/firestore";
import { roundMoney, colomboToday } from "./quotations.service.js";

export const PAYMENT_METHODS = ["cash", "bank_transfer", "card_machine", "cheque"];
const MAX_PAYMENTS = 50;
const DEFAULT_DAYS_TO_PAY = 14;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function checkId(id) {
  if (typeof id !== "string" || !id || id.includes("/")) throw httpError(404, "Invoice not found");
}

const isRealDate = (text) => {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
};

// "2026-12-30" + 14 days -> "2027-01-13"
export function addDays(text, days) {
  const date = new Date(`${text}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// "2027-01-13" -> "13 Jan 2027"
const longDay = (text) => new Date(`${text}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const formatLkr = (value) => `LKR ${Number(value).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// revision 1 is the first invoice for a job; a re-issue after a void is revision 2 and shows "-R2"
export function invoiceNumber(inspectionId, issueDate, revision = 1) {
  const base = `INV-${issueDate.replace(/-/g, "")}-${String(inspectionId).slice(-4).toUpperCase()}`;
  return revision > 1 ? `${base}-R${revision}` : base;
}

// Works out the money status from the payments. Rounded, so 0.1 + 0.2 never leaves 0.00000001 unpaid.
export function paymentTotals(total, payments) {
  const amountPaid = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
  const balance = roundMoney(total - amountPaid);
  const status = balance <= 0 ? "paid" : amountPaid > 0 ? "partially_paid" : "unpaid";
  return { amountPaid, balance, status };
}

const isOpen = (invoice) => invoice.status === "unpaid" || invoice.status === "partially_paid";

// notifier (optional): tells the customer about a new invoice and about each payment (see notifications.service.js)
export function createInvoicesService(db, clock = () => new Date(), notifier = null) {
  const today = () => colomboToday(clock());
  const withOverdue = (invoice) => ({ ...invoice, overdue: isOpen(invoice) && invoice.dueDate < today() });

  async function readMany(collection, ids) {
    const unique = [...new Set(ids.filter((id) => typeof id === "string" && id && !id.includes("/")))];
    const docs = await Promise.all(unique.map((id) => db.collection(collection).doc(id).get()));
    const map = {};
    docs.forEach((doc, index) => {
      if (doc.exists) map[unique[index]] = doc.data();
    });
    return map;
  }

  // Customers only see their own invoices, and never a voided one. A scope key that is present but
  // empty (a profile without customerId) matches nothing.
  const inScope = (invoice, scope) =>
    (!("customerId" in scope) || (Boolean(scope.customerId) && invoice.customerId === scope.customerId && invoice.status !== "void"));

  async function allInvoices(scope = {}) {
    let query = db.collection("invoices");
    if ("customerId" in scope) query = query.where("customerId", "==", scope.customerId || "none");
    const snapshot = await query.get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })).filter((invoice) => inScope(invoice, scope));
  }

  // ---- reading ----

  // One row per invoice, newest first. status: "unpaid" | "partially_paid" | "paid" | "void" | "overdue"
  async function listInvoices(scope = {}, { status } = {}) {
    const invoices = (await allInvoices(scope)).map(withOverdue);
    const shown = invoices
      .filter((invoice) => !status || (status === "overdue" ? invoice.overdue : invoice.status === status))
      .sort((a, b) => (a.issueDate < b.issueDate ? 1 : a.issueDate > b.issueDate ? -1 : 0));

    const [customers, locations, services] = await Promise.all([
      readMany("customers", shown.map((i) => i.customerId)),
      readMany("serviceLocations", shown.map((i) => i.locationId)),
      readMany("serviceCategories", shown.map((i) => i.serviceCategoryId)),
    ]);

    return shown.map((invoice) => ({
      inspectionId: invoice.inspectionId || invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      total: invoice.total,
      amountPaid: invoice.amountPaid,
      balance: invoice.balance,
      status: invoice.status,
      overdue: invoice.overdue,
      currency: invoice.currency,
      customerName: customers[invoice.customerId]?.displayName || "Customer",
      locationName: locations[invoice.locationId]?.name || "-",
      serviceName: services[invoice.serviceCategoryId]?.name || "Service",
    }));
  }

  // The full invoice. 404 for anything the caller may not see.
  async function getInvoice(inspectionId, scope = {}) {
    checkId(inspectionId);
    const doc = await db.collection("invoices").doc(inspectionId).get();
    if (!doc.exists || !inScope({ id: doc.id, ...doc.data() }, scope)) throw httpError(404, "Invoice not found");
    const invoice = withOverdue({ id: doc.id, ...doc.data() });

    const [customerDoc, locationDoc, serviceDoc, companyDoc] = await Promise.all([
      db.collection("customers").doc(invoice.customerId).get(),
      db.collection("serviceLocations").doc(invoice.locationId).get(),
      db.collection("serviceCategories").doc(invoice.serviceCategoryId).get(),
      db.collection("settings").doc("company").get(),
    ]);
    const customer = customerDoc.exists ? customerDoc.data() : {};
    const location = locationDoc.exists ? locationDoc.data() : {};
    const company = companyDoc.exists ? companyDoc.data() : {};

    return {
      inspectionId: invoice.inspectionId || invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      notes: invoice.notes || "",
      status: invoice.status,
      overdue: invoice.overdue,
      voidReason: invoice.status === "void" ? invoice.voidReason || "" : null,
      currency: invoice.currency || "LKR",
      company: {
        name: "PCI Colombo (Pvt) Ltd",
        hotline: company.hotline ?? null,
        email: company.email ?? null,
        address: company.address ?? null,
      },
      customer: { name: customer.displayName || "Customer", contactNumber: customer.contactNumber || null },
      location: {
        name: location.name || "-",
        address: [location.addressLine1, location.city].filter(Boolean).join(", ") || null,
      },
      service: { name: serviceDoc.exists ? serviceDoc.data().name : "Service" },
      lines: invoice.lines,
      subtotal: invoice.subtotal,
      discount: invoice.discount,
      taxRate: invoice.taxRate,
      taxAmount: invoice.taxAmount,
      total: invoice.total,
      amountPaid: invoice.amountPaid,
      balance: invoice.balance,
      // no user ids in the reply
      payments: (invoice.payments || []).map(({ id, amount, method, paidOn, reference }) => ({
        id, amount, method, paidOn, reference: reference || "",
      })),
    };
  }

  // Accepted quotations that have no invoice yet (what staff can invoice now)
  async function listBillable() {
    const [quotationSnap, invoiceSnap] = await Promise.all([
      db.collection("quotations").where("status", "==", "accepted").get(),
      db.collection("invoices").get(),
    ]);
    // a voided invoice does not count: that job can be invoiced again
    const invoiced = new Set(invoiceSnap.docs.filter((doc) => doc.data().status !== "void").map((doc) => doc.id));
    const quotes = quotationSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })).filter((q) => !invoiced.has(q.id));

    const [customers, locations, services] = await Promise.all([
      readMany("customers", quotes.map((q) => q.customerId)),
      readMany("serviceLocations", quotes.map((q) => q.locationId)),
      readMany("serviceCategories", quotes.map((q) => q.serviceCategoryId)),
    ]);

    return quotes.map((q) => ({
      inspectionId: q.inspectionId || q.id,
      total: q.total,
      currency: q.currency || "LKR",
      quotationVersion: q.version,
      customerName: customers[q.customerId]?.displayName || "Customer",
      locationName: locations[q.locationId]?.name || "-",
      serviceName: services[q.serviceCategoryId]?.name || "Service",
    }));
  }

  // Money totals for the management report. from / to: "YYYY-MM-DD" (optional).
  //   invoiced   = invoices issued in the range        collected = payments made in the range
  //   outstanding / overdue = as of today (not limited by the range)
  async function financeSummary({ from, to } = {}) {
    const invoices = (await allInvoices()).map(withOverdue);
    const inRange = (day) => (!from || day >= from) && (!to || day <= to);
    const live = invoices.filter((invoice) => invoice.status !== "void");
    const open = live.filter(isOpen);

    const byMethod = Object.fromEntries(PAYMENT_METHODS.map((method) => [method, 0]));
    let collected = 0;
    for (const invoice of invoices) {
      for (const payment of invoice.payments || []) {
        if (!inRange(payment.paidOn)) continue;
        collected += payment.amount;
        byMethod[payment.method] = (byMethod[payment.method] || 0) + payment.amount;
      }
    }
    for (const method of Object.keys(byMethod)) byMethod[method] = roundMoney(byMethod[method]);

    const overdue = open.filter((invoice) => invoice.overdue);
    return {
      currency: "LKR",
      invoicedCount: live.filter((invoice) => inRange(invoice.issueDate)).length,
      invoiced: roundMoney(live.filter((invoice) => inRange(invoice.issueDate)).reduce((s, i) => s + i.total, 0)),
      collected: roundMoney(collected),
      collectedByMethod: byMethod,
      outstanding: roundMoney(open.reduce((s, i) => s + i.balance, 0)),
      outstandingCount: open.length,
      overdue: roundMoney(overdue.reduce((s, i) => s + i.balance, 0)),
      overdueCount: overdue.length,
    };
  }

  // ---- writing ----

  async function createInvoice(inspectionId, input = {}, user = {}) {
    checkId(inspectionId);
    const issueDate = today();
    const dueDate = input.dueDate === undefined || input.dueDate === "" ? addDays(issueDate, DEFAULT_DAYS_TO_PAY) : input.dueDate;
    const notes = typeof input.notes === "string" ? input.notes.trim() : "";

    if (!isRealDate(dueDate)) throw httpError(400, "The due date must be a date (YYYY-MM-DD)");
    if (dueDate < issueDate) throw httpError(400, "The due date can't be in the past");
    if (notes.length > 500) throw httpError(400, "Notes can be 500 characters at most");

    const quotationRef = db.collection("quotations").doc(inspectionId);
    const invoiceRef = db.collection("invoices").doc(inspectionId);

    let customerId = null;
    let total = 0;
    let number = "";
    await db.runTransaction(async (tx) => {
      const [quotationDoc, invoiceDoc] = await Promise.all([tx.get(quotationRef), tx.get(invoiceRef)]);
      if (!quotationDoc.exists) throw httpError(404, "There is no quotation for this job");
      const quotation = quotationDoc.data();
      if (quotation.status !== "accepted") throw httpError(409, "The customer has not accepted the quotation yet");
      // One live invoice per job. A voided one does not block a new one: it is copied to
      // "invoicesVoided" (kept for the record) and the new invoice takes its place as the next revision.
      let revision = 1;
      if (invoiceDoc.exists) {
        const old = invoiceDoc.data();
        if (old.status !== "void") throw httpError(409, "An invoice already exists for this job");
        revision = (old.revision || 1) + 1;
        tx.set(db.collection("invoicesVoided").doc(`${inspectionId}-r${revision - 1}`), old);
      }
      number = invoiceNumber(inspectionId, issueDate, revision);
      customerId = quotation.customerId;
      total = quotation.total;

      tx.set(invoiceRef, {
        inspectionId,
        requestId: quotation.requestId ?? null,
        customerId: quotation.customerId,
        locationId: quotation.locationId,
        serviceCategoryId: quotation.serviceCategoryId,
        quotationVersion: quotation.version ?? 1,
        invoiceNumber: number,
        revision,
        issueDate,
        dueDate,
        notes,
        lines: quotation.lines,
        subtotal: quotation.subtotal,
        discount: quotation.discount,
        taxRate: quotation.taxRate,
        taxAmount: quotation.taxAmount,
        total: quotation.total,
        currency: quotation.currency || "LKR",
        payments: [],
        amountPaid: 0,
        balance: quotation.total,
        status: quotation.total <= 0 ? "paid" : "unpaid",
        createdByUid: user.uid ?? null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    await notifier?.notifyCustomer(customerId, {
      type: "invoice_created",
      title: "New invoice",
      message: `Your invoice ${number} for ${formatLkr(total)} is ready. It is due on ${longDay(dueDate)}.`,
      link: `/customer/invoices/${inspectionId}`,
      email: true,
    });
    return getInvoice(inspectionId);
  }

  async function recordPayment(inspectionId, input = {}, user = {}) {
    checkId(inspectionId);
    const { amount, method, paidOn } = input;
    const reference = typeof input.reference === "string" ? input.reference.trim() : "";

    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      throw httpError(400, "The amount must be more than 0");
    }
    if (!PAYMENT_METHODS.includes(method)) throw httpError(400, "Choose how the customer paid");
    if (!isRealDate(paidOn)) throw httpError(400, "The payment date must be a date (YYYY-MM-DD)");
    if (paidOn > today()) throw httpError(400, "The payment date can't be in the future");
    if (reference.length > 100) throw httpError(400, "The reference can be 100 characters at most");
    const cleanAmount = roundMoney(amount);

    const ref = db.collection("invoices").doc(inspectionId);
    let customerId = null;
    let number = "";
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) throw httpError(404, "Invoice not found");
      const invoice = doc.data();
      customerId = invoice.customerId;
      number = invoice.invoiceNumber;
      if (invoice.status === "void") throw httpError(409, "This invoice was voided");
      if (invoice.status === "paid") throw httpError(409, "This invoice is already fully paid");
      const payments = invoice.payments || [];
      if (payments.length >= MAX_PAYMENTS) throw httpError(409, "Too many payments on one invoice");
      if (cleanAmount > invoice.balance) throw httpError(400, `The payment is more than the balance (${invoice.balance.toFixed(2)})`);

      const next = [...payments, {
        id: `p${payments.length + 1}`,
        amount: cleanAmount,
        method,
        paidOn,
        reference,
        recordedByUid: user.uid ?? null,
        recordedAt: clock().toISOString(),
      }];
      tx.update(ref, { payments: next, ...paymentTotals(invoice.total, next), updatedAt: FieldValue.serverTimestamp() });
    });

    const updated = await getInvoice(inspectionId);
    await notifier?.notifyCustomer(customerId, {
      type: "payment_received",
      title: "Payment received",
      message: `We received ${formatLkr(cleanAmount)} for invoice ${number}. ${updated.balance > 0 ? `Balance to pay: ${formatLkr(updated.balance)}.` : "It is now fully paid. Thank you!"}`,
      link: `/customer/invoices/${inspectionId}`,
      email: true,
    });
    return updated;
  }

  async function voidInvoice(inspectionId, input = {}, user = {}) {
    checkId(inspectionId);
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    if (reason.length < 3 || reason.length > 200) throw httpError(400, "Give a reason of 3 to 200 characters");

    const ref = db.collection("invoices").doc(inspectionId);
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) throw httpError(404, "Invoice not found");
      const invoice = doc.data();
      if (invoice.status === "void") throw httpError(409, "This invoice is already voided");
      if ((invoice.payments || []).length > 0) throw httpError(409, "Payments were recorded, so this invoice can't be voided");
      tx.update(ref, {
        status: "void",
        voidReason: reason,
        voidedByUid: user.uid ?? null,
        voidedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return getInvoice(inspectionId);
  }

  return { listInvoices, getInvoice, listBillable, financeSummary, createInvoice, recordPayment, voidInvoice };
}
