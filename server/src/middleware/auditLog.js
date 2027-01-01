// Owner: Yasasmi (Leader). The audit log: a record of WHO changed WHAT and WHEN.
// One middleware for the whole API, so nobody has to remember to log (and nobody can forget).
//
// After a request has finished it writes ONE record when ALL of these are true:
//   - the request changes data (POST, PUT, PATCH or DELETE)
//   - it succeeded (status below 400)
//   - a signed-in person made it (req.user is set by verifyToken)
// The record holds: time, who (uid, email, role), what (a plain sentence), the route pattern,
// the id of the thing changed, and the status. It NEVER stores the request body, passwords,
// codes, tokens or the IP address, so the log cannot leak private data.
// A failure to write the record is only logged on the server; it never breaks the request.
import { FieldValue } from "firebase-admin/firestore";

const CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Not worth recording: reading the bell is not a change worth auditing
const SKIPPED = [/^\/api\/notifications(\/|$)/, /^\/api\/auth\/2fa\/send$/];

// The exact sentences for the important actions (method + route pattern)
const EXACT = [
  ["POST", /^\/api\/auth\/2fa\/verify$/, "Signed in with the two-step code"],
  ["POST", /^\/api\/admin\/invoices\/:[^/]+$/, "Created an invoice"],
  ["POST", /^\/api\/admin\/invoices\/:[^/]+\/payments$/, "Recorded a payment"],
  ["PATCH", /^\/api\/admin\/invoices\/:[^/]+\/void$/, "Voided an invoice"],
  ["PATCH", /^\/api\/admin\/leave-requests\/:[^/]+$/, "Decided a leave request"],
  ["PUT", /^\/api\/privacy\/consent$/, "Saved privacy choices"],
  ["POST", /^\/api\/privacy\/requests$/, "Sent a privacy request"],
  ["PATCH", /^\/api\/admin\/privacy-requests\/:[^/]+$/, "Answered a privacy request"],
];

// The part of the website a route belongs to, in words
const AREAS = {
  inventory: "inventory",
  "pest-categories": "pest categories",
  "service-categories": "service categories",
  users: "user accounts",
  "compliance-documents": "safety documents",
  feedback: "customer reviews",
  settings: "company settings",
  invoices: "invoices",
  quotations: "quotations",
  requests: "service requests",
  locations: "locations",
  inspections: "inspections",
  "treatment-plans": "treatment plans",
  leave: "leave requests",
  "leave-requests": "leave requests",
};
const VERBS = { POST: "Added to", PUT: "Changed", PATCH: "Changed", DELETE: "Removed from" };

// "PATCH /api/admin/inventory/:id/stock" -> "Changed inventory"
export function describeAction(method, route) {
  for (const [m, pattern, text] of EXACT) if (m === method && pattern.test(route)) return text;
  const parts = route.split("/").filter((part) => part && !part.startsWith(":"));
  const area = parts.slice(2).find((part) => AREAS[part]); // skip "api" and the role area
  return area ? `${VERBS[method]} ${AREAS[area]}` : `${VERBS[method]} data (${parts.slice(1).join("/") || "api"})`;
}

export function createAuditLog(db, clock = () => new Date()) {
  return function auditLog(req, res, next) {
    if (!CHANGING.has(req.method)) return next();
    res.on("finish", () => {
      try {
        if (res.statusCode >= 400 || !req.user || !req.route) return;
        const route = `${req.baseUrl}${req.route.path === "/" ? "" : req.route.path}`;
        if (SKIPPED.some((pattern) => pattern.test(route))) return;
        const firstParam = Object.values(req.params || {})[0];
        const write = db.collection("auditLogs").doc().set({
          createdAt: FieldValue.serverTimestamp(),
          actorUid: req.user.uid,
          actorEmail: req.user.email || null,
          actorRole: req.user.role,
          method: req.method,
          route,
          targetId: typeof firstParam === "string" ? firstParam.slice(0, 100) : null,
          action: describeAction(req.method, route),
          status: res.statusCode,
          clientTime: clock().toISOString(),
        });
        Promise.resolve(write).catch((error) => console.error("Audit log not written:", error.message));
      } catch (error) {
        console.error("Audit log not written:", error.message);
      }
    });
    next();
  };
}
