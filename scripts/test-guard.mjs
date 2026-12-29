import assert from "node:assert/strict";
import { enforceRateLimit } from "../lib/guard.js";

function request(ip, scope, limit = 2) {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  const allowed = enforceRateLimit({
    headers: { "x-forwarded-for": ip },
    socket: { remoteAddress: "127.0.0.1" }
  }, res, { limit, scope, windowMs: 60_000 });
  return { allowed, res };
}

const first = request("198.51.100.10", "guard-test");
assert.equal(first.allowed, true);
assert.equal(first.res.headers["X-RateLimit-Limit"], "2");
assert.equal(first.res.headers["X-RateLimit-Remaining"], "1");

const second = request("198.51.100.10", "guard-test");
assert.equal(second.allowed, true);
assert.equal(second.res.headers["X-RateLimit-Remaining"], "0");

const blocked = request("198.51.100.10", "guard-test");
assert.equal(blocked.allowed, false);
assert.equal(blocked.res.statusCode, 429);
assert.equal(blocked.res.headers["Cache-Control"], "no-store");
assert.ok(Number(blocked.res.headers["Retry-After"]) > 0);
assert.equal(blocked.res.body?.ok, false);

assert.equal(request("198.51.100.11", "guard-test").allowed, true, "A different client key must have an independent bucket.");
assert.equal(request("198.51.100.10", "another-scope").allowed, true, "Rate-limit scopes must be isolated.");

console.log("Rate-limit guard: per-key limits, remaining count, 429, no-store and scope isolation passed.");
