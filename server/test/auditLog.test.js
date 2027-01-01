import { test, after } from "node:test";
import assert from "node:assert/strict";
import express, { Router } from "express";
import { createMemoryDb, ts } from "../testing/memoryDb.js";
import { createAuditLog, describeAction } from "../src/middleware/auditLog.js";
import { createAuditLogService } from "../src/services/auditLog.service.js";

test("plain-words descriptions for important and ordinary actions", () => {
  assert.equal(describeAction("POST", "/api/admin/invoices/:inspectionId"), "Created an invoice");
  assert.equal(describeAction("POST", "/api/admin/invoices/:inspectionId/payments"), "Recorded a payment");
  assert.equal(describeAction("PATCH", "/api/admin/invoices/:inspectionId/void"), "Voided an invoice");
  // the Sub Admin's invoices are described the same way (not "Added to invoices")
  assert.equal(describeAction("POST", "/api/sub-admin/invoices/:inspectionId"), "Created an invoice");
  assert.equal(describeAction("POST", "/api/sub-admin/invoices/:inspectionId/payments"), "Recorded a payment");
  assert.equal(describeAction("PATCH", "/api/admin/leave-requests/:id"), "Decided a leave request");
  assert.equal(describeAction("POST", "/api/auth/2fa/verify"), "Signed in with the two-step code");
  assert.equal(describeAction("PATCH", "/api/admin/inventory/:id"), "Changed inventory");
  assert.equal(describeAction("POST", "/api/admin/inventory/:id/stock"), "Added to inventory");
  assert.equal(describeAction("DELETE", "/api/admin/users/:id"), "Removed from user accounts");
  assert.equal(describeAction("POST", "/api/sub-admin/quotations/:id"), "Added to quotations");
  assert.equal(describeAction("PUT", "/api/admin/settings"), "Changed company settings");
  assert.match(describeAction("POST", "/api/customers/strange/:id"), /^Added to data \(/);
});

// A small app: the middleware, a fake login, a nested router (like the real server) and some routes
function makeApp(db, user) {
  const app = express();
  app.use(express.json());
  app.use("/api", createAuditLog(db));
  const admin = Router();
  const invoices = Router();
  const login = (req, res, next) => { if (user) req.user = user; next(); };
  invoices.use(login);
  invoices.post("/:inspectionId/payments", (req, res) => res.status(201).json({ ok: true }));
  invoices.post("/:inspectionId", (req, res) => res.status(409).json({ ok: false })); // refused
  invoices.get("/:inspectionId", (req, res) => res.json({ ok: true }));
  admin.use("/invoices", invoices);
  app.use("/api/admin", admin);
  const notifications = Router();
  notifications.use(login);
  notifications.patch("/read-all", (req, res) => res.json({ ok: true }));
  app.use("/api/notifications", notifications);
  const root = Router();
  root.use(login);
  root.put("/", (req, res) => res.json({ ok: true }));
  app.use("/api/admin/settings", root);
  return app;
}

const servers = [];
async function start(db, user) {
  const server = await new Promise((resolve) => { const s = makeApp(db, user).listen(0, "127.0.0.1", () => resolve(s)); });
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}
after(() => servers.forEach((s) => s.close()));
const wait = () => new Promise((r) => setTimeout(r, 50));

test("a successful change by a signed-in person is recorded, without the body", async () => {
  const data = { auditLogs: {} };
  const db = createMemoryDb(data);
  const base = await start(db, { uid: "u1", email: "admin@example.test", role: "main_admin" });
  const res = await fetch(`${base}/api/admin/invoices/insp-1/payments`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ amount: 500, secret: "do-not-store-me", password: "hunter2" }),
  });
  assert.equal(res.status, 201);
  await wait();
  const saved = Object.values(data.auditLogs);
  assert.equal(saved.length, 1);
  const [row] = saved;
  assert.equal(row.actorUid, "u1");
  assert.equal(row.actorEmail, "admin@example.test");
  assert.equal(row.actorRole, "main_admin");
  assert.equal(row.action, "Recorded a payment");
  assert.equal(row.route, "/api/admin/invoices/:inspectionId/payments");
  assert.equal(row.targetId, "insp-1");
  assert.equal(row.status, 201);
  const text = JSON.stringify(row);
  assert.ok(!text.includes("do-not-store-me") && !text.includes("hunter2") && !text.includes("500"), "the body is never stored");
});

test("not recorded: reading, failed changes, anonymous people, and the bell", async () => {
  const data = { auditLogs: {} };
  const base = await start(createMemoryDb(data), { uid: "u1", email: "a@x", role: "main_admin" });
  await fetch(`${base}/api/admin/invoices/x`);                                   // reading
  await fetch(`${base}/api/admin/invoices/x`, { method: "POST" });               // refused (409)
  await fetch(`${base}/api/notifications/read-all`, { method: "PATCH" });        // the bell
  await wait();
  assert.equal(Object.keys(data.auditLogs).length, 0);

  const data2 = { auditLogs: {} };
  const anon = await start(createMemoryDb(data2), null);
  await fetch(`${anon}/api/admin/invoices/x/payments`, { method: "POST" });      // nobody signed in
  await wait();
  assert.equal(Object.keys(data2.auditLogs).length, 0);
});

test("a route with a root path is described with its mount path", async () => {
  const data = { auditLogs: {} };
  const base = await start(createMemoryDb(data), { uid: "u2", email: "b@x", role: "main_admin" });
  await fetch(`${base}/api/admin/settings`, { method: "PUT" });
  await wait();
  const [row] = Object.values(data.auditLogs);
  assert.equal(row.route, "/api/admin/settings");
  assert.equal(row.action, "Changed company settings");
  assert.equal(row.targetId, null);
});

test("a database failure never breaks the request", async () => {
  const broken = { collection: () => ({ doc: () => ({ set: async () => { throw new Error("db down"); } }) }) };
  const base = await start(broken, { uid: "u1", email: "a@x", role: "main_admin" });
  const quiet = console.error; console.error = () => {};
  try {
    const res = await fetch(`${base}/api/admin/invoices/x/payments`, { method: "POST" });
    assert.equal(res.status, 201);
    await wait();
  } finally { console.error = quiet; }
});

function entry(id, iso, over = {}) {
  return { createdAt: ts(iso), actorUid: "u", actorEmail: "admin@example.test", actorRole: "main_admin", method: "POST", route: "/r", targetId: "t1", action: "Created an invoice", status: 201, ...over };
}

test("reading the log: newest first, filters, limits and clear errors", async () => {
  const db = createMemoryDb({
    auditLogs: {
      a: entry("a", "2026-12-28T05:00:00Z"),
      b: entry("b", "2026-12-29T05:00:00Z", { actorEmail: "sub@example.test", actorRole: "sub_admin", action: "Added to quotations", targetId: "insp-9" }),
      c: entry("c", "2026-12-30T05:00:00Z", { actorEmail: "cust@example.test", actorRole: "customer", action: "Added to service requests" }),
      d: entry("d", "2026-12-29T19:00:00Z", { action: "Recorded a payment" }), // 30 Dec 00:30 in Sri Lanka
    },
  });
  const s = createAuditLogService(db);
  let r = await s.listEntries();
  assert.deepEqual(r.entries.map((e) => e.id), ["c", "d", "b", "a"]);
  assert.equal(r.total, 4);
  assert.ok(!("actorUid" in r.entries[0]) && !("route" in r.entries[0]) && !("status" in r.entries[0]), "no internal fields");
  assert.equal(r.entries[0].at, "2026-12-30T05:00:00.000Z");

  r = await s.listEntries({ role: "sub_admin" });
  assert.deepEqual(r.entries.map((e) => e.id), ["b"]);
  r = await s.listEntries({ from: "2026-12-30", to: "2026-12-30" });
  assert.deepEqual(r.entries.map((e) => e.id), ["c", "d"], "the day is the Sri Lanka day");
  r = await s.listEntries({ q: "QUOTATIONS" });
  assert.deepEqual(r.entries.map((e) => e.id), ["b"]);
  r = await s.listEntries({ q: "insp-9" });
  assert.deepEqual(r.entries.map((e) => e.id), ["b"], "search finds the target id");
  r = await s.listEntries({ limit: "2" });
  assert.equal(r.entries.length, 2);
  assert.equal(r.total, 4);
  assert.equal(r.shown, 2);
  assert.equal((await s.listEntries({ limit: "-5" })).entries.length, 1, "a silly limit becomes 1");

  const bad = (input, text) => assert.rejects(s.listEntries(input), (e) => e.status === 400 && e.message.includes(text));
  await bad({ from: "30/12/2026" }, "Dates");
  await bad({ to: "2026-02-30" }, "Dates");
  await bad({ from: "2026-12-31", to: "2026-12-01" }, "before");
  await bad({ role: "root" }, "role");
});
