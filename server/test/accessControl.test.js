// Access-control test (OWASP Top 10 #1: Broken Access Control).
// It reads every route that the server defines, then calls each one:
//   - with no login            -> must be refused (401)
//   - as each of the 4 roles   -> only the right role may get in, the others get 403
// When someone adds a new route, it is included automatically. A route outside the four
// role areas must be added to OTHER_ROUTES below on purpose, so it gets reviewed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "test";
process.env.FIREBASE_PROJECT_ID ||= "access-control-test";
process.env.RATE_LIMIT_API_MAX = "1000000"; // this test sends many requests from one IP

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const ROLES = ["main_admin", "sub_admin", "employee", "customer"];
const DENIED_MESSAGE = "Access denied. Insufficient permissions.";

// Who may use each area (everything below the prefix)
const AREAS = {
  "/api/admin": ["main_admin"],
  "/api/sub-admin": ["sub_admin"],
  "/api/customers": ["customer"],
  "/api/employee": ["employee"],
};

// Routes outside the areas. "public" = anyone, "signed-in" = any role with a valid login,
// an array = only those roles.
const OTHER_ROUTES = {
  "GET /": "public",
  "GET /api/health": "public",
  "POST /api/auth/register": "public",
  "POST /api/auth/google": "public",
  "GET /api/auth/me": "signed-in",
  "POST /api/auth/2fa/send": "signed-in",
  "POST /api/auth/2fa/verify": "signed-in",
  "GET /api/auth/sub-admin-test": ["sub_admin"],
  "GET /api/categories/approved-chemicals": "public",
  "GET /api/categories/pests": "signed-in",
  "GET /api/categories/services": "signed-in",
  "GET /api/categories/chemicals": "signed-in",
  "GET /api/feedback/public": "public",
  "GET /api/feedback/mine": ["customer"],
  "POST /api/feedback": ["customer"],
  "GET /api/settings/public": "public",
  "GET /api/notifications": "signed-in",
  "PATCH /api/notifications/read-all": "signed-in",
  "PATCH /api/notifications/:id/read": "signed-in",
  "GET /api/privacy/consent": "signed-in",
  "PUT /api/privacy/consent": "signed-in",
  "GET /api/privacy/my-data": "signed-in",
  "GET /api/privacy/requests": "signed-in",
  "POST /api/privacy/requests": "signed-in",
};

// ---- Read the route files (no guessing: the same files the server runs) ----

function readClean(file) {
  return fs.readFileSync(file, "utf8").replace(/^\s*\/\/.*$/gm, "");
}

function importsOf(file, code) {
  const map = new Map(); // variable name -> file
  const dir = path.dirname(file);
  for (const m of code.matchAll(/import\s+(\w+)\s+from\s+["'](\.[^"']+)["']/g)) {
    map.set(m[1], path.resolve(dir, m[2]));
  }
  for (const m of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*["'](\.[^"']+)["']/g)) {
    for (const name of m[1].split(",")) {
      const local = name.split(/\s+as\s+/).pop().trim();
      if (local) map.set(local, path.resolve(dir, m[2]));
    }
  }
  return map;
}

function joinPaths(a, b) {
  const joined = `${a}/${b}`.replace(/\/+/g, "/");
  return joined.length > 1 ? joined.replace(/\/$/, "") : joined;
}

const seenFiles = new Set();
let routeCallCount = 0; // every router.get(...) / app.post(...) found in the source

function collectRoutes(file, prefix) {
  seenFiles.add(file);
  const code = readClean(file);
  const imports = importsOf(file, code);
  const routes = [];

  routeCallCount += [...code.matchAll(/\b(?:router|app)\.(?:get|post|put|patch|delete)\(/g)].length;

  for (const m of code.matchAll(
    /\b(?:router|app)\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]/g
  )) {
    routes.push({ method: m[1].toUpperCase(), path: joinPaths(prefix, m[2]) });
  }

  for (const m of code.matchAll(/\b(?:router|app)\.use\(\s*["']([^"']+)["']\s*,\s*(\w+)\s*\)/g)) {
    const child = imports.get(m[2]);
    if (child) routes.push(...collectRoutes(child, joinPaths(prefix, m[1])));
  }
  return routes;
}

const ALL_ROUTES = collectRoutes(path.join(srcDir, "app.js"), "");
const key = (r) => `${r.method} ${r.path}`;
const concrete = (p) => p.replace(/:[A-Za-z0-9_]+/g, "x1");
const areaOf = (p) => Object.keys(AREAS).find((prefix) => p === prefix || p.startsWith(`${prefix}/`));

// ---- Start the real app with the fake Firebase ----

let server;
let base;

before(async () => {
  const { installFirebaseFake } = await import("../testing/firebaseFake.js");
  installFirebaseFake();
  const { default: app } = await import("../src/app.js");
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  // Expected "Server error" lines from handlers that meet the empty fake database
  console.error = () => {};
});

after(() => server?.close());

async function call(method, urlPath, token) {
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(base + concrete(urlPath), {
    method,
    headers,
    body: method === "GET" ? undefined : "{}",
    signal: AbortSignal.timeout(5000),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    // not JSON
  }
  return { status: res.status, body };
}

const refusedForRole = (r) => r.status === 403 && r.body?.message === DENIED_MESSAGE;

// ---- The tests ----

test("the route reader finds every route in the source (nothing is hidden from this test)", () => {
  assert.equal(
    ALL_ROUTES.length,
    routeCallCount,
    "A route is written in a way this test cannot read (for example a path stored in a variable). " +
      "Write the path as a plain string, or update test/accessControl.test.js."
  );
  assert.ok(ALL_ROUTES.length > 40, `only ${ALL_ROUTES.length} routes found`);
});

test("every route is either inside a role area or listed on purpose in OTHER_ROUTES", () => {
  const unknown = ALL_ROUTES.filter((r) => !areaOf(r.path) && !(key(r) in OTHER_ROUTES)).map(key);
  assert.deepEqual(unknown, [], "New route outside the role areas: add it to OTHER_ROUTES (and say who may use it).");

  const gone = Object.keys(OTHER_ROUTES).filter((k) => !ALL_ROUTES.some((r) => key(r) === k));
  assert.deepEqual(gone, [], "OTHER_ROUTES lists a route that no longer exists.");
});

test("no login -> 401 on every route that needs a login", async () => {
  const failures = [];
  for (const route of ALL_ROUTES) {
    const policy = areaOf(route.path) ? AREAS[areaOf(route.path)] : OTHER_ROUTES[key(route)];
    if (policy === "public") continue;
    const r = await call(route.method, route.path, null);
    if (r.status !== 401) failures.push(`${key(route)} answered ${r.status}`);
  }
  assert.deepEqual(failures, []);
});

test("wrong role -> 403, right role is let in (every route in the four areas and the role-only routes)", async () => {
  const failures = [];
  let checked = 0;
  for (const route of ALL_ROUTES) {
    const policy = areaOf(route.path) ? AREAS[areaOf(route.path)] : OTHER_ROUTES[key(route)];
    if (!Array.isArray(policy)) continue;
    for (const role of ROLES) {
      const r = await call(route.method, route.path, role);
      checked += 1;
      if (policy.includes(role)) {
        if (r.status === 401 || refusedForRole(r) || r.body?.code === "TWO_FACTOR_REQUIRED") {
          failures.push(`${key(route)}: ${role} should be allowed but got ${r.status}`);
        }
      } else if (!refusedForRole(r)) {
        failures.push(`${key(route)}: ${role} should get 403 but got ${r.status}`);
      }
    }
  }
  assert.deepEqual(failures, []);
  assert.ok(checked > 150, `only ${checked} role checks ran`);
});

test("routes for any signed-in role let every role in; public routes need no login", async () => {
  const failures = [];
  for (const [k, policy] of Object.entries(OTHER_ROUTES)) {
    if (policy !== "signed-in" && policy !== "public") continue;
    const [method, urlPath] = k.split(" ");
    if (method !== "GET") continue; // POST /api/auth/* send emails or create accounts: skipped on purpose
    for (const role of ROLES) {
      const r = await call(method, urlPath, policy === "public" ? null : role);
      if (r.status === 401 || refusedForRole(r)) failures.push(`${k} refused ${role} (${r.status})`);
    }
  }
  assert.deepEqual(failures, []);
});

test("sign-in problems are refused", async () => {
  const bad = await call("GET", "/api/admin/dashboard", "not-a-real-token");
  assert.equal(bad.status, 401, "invalid token");

  const archived = await call("GET", "/api/feedback/mine", "archived_customer");
  assert.equal(archived.status, 403, "archived account");
  assert.match(archived.body.message, /not active/);

  const noCode = await call("GET", "/api/sub-admin/service-requests", "staff_without_code");
  assert.equal(noCode.status, 403, "staff who did not enter the emailed code");
  assert.equal(noCode.body.code, "TWO_FACTOR_REQUIRED");
});

test("security headers are on every reply, and nothing leaks the framework", async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(res.headers.get("x-powered-by"), null);
  assert.equal(res.headers.get("strict-transport-security"), null, "HSTS only over HTTPS");

  const https = await fetch(`${base}/api/health`, { headers: { "x-forwarded-proto": "https" } });
  assert.match(https.headers.get("strict-transport-security"), /max-age=/);

  const notFound = await fetch(`${base}/api/nothing-here`);
  assert.equal(notFound.status, 404);
  assert.equal(notFound.headers.get("x-content-type-options"), "nosniff");
});

test("a request body over 100 kb is refused with 413", async () => {
  const res = await fetch(`${base}/api/feedback`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ comment: "x".repeat(150 * 1024) }),
  });
  assert.equal(res.status, 413);
  const body = await res.json();
  assert.equal(body.success, false);
});
