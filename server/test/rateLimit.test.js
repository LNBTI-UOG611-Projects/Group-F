import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit } from "../src/middleware/rateLimit.js";

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("rateLimit lets requests through until the limit, then answers 429 with Retry-After", () => {
  const limit = rateLimit({ windowMs: 60_000, max: 3, message: "slow down" });
  const req = { ip: "10.0.0.1" };
  let passed = 0;
  for (let i = 0; i < 3; i += 1) limit(req, fakeRes(), () => { passed += 1; });
  assert.equal(passed, 3);

  const res = fakeRes();
  limit(req, res, () => { passed += 1; });
  assert.equal(passed, 3, "4th request must not pass");
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.message, "slow down");
  assert.ok(Number(res.headers["Retry-After"]) > 0);
});

test("rateLimit counts each IP address on its own", () => {
  const limit = rateLimit({ windowMs: 60_000, max: 1, message: "no" });
  let passed = 0;
  limit({ ip: "10.0.0.1" }, fakeRes(), () => { passed += 1; });
  limit({ ip: "10.0.0.2" }, fakeRes(), () => { passed += 1; });
  assert.equal(passed, 2);
});
