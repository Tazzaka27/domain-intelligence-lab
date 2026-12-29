import assert from "node:assert/strict";
import { consumeRateLimit, enforceRateLimit } from "../lib/guard.js";

function response() {
  return {
    statusCode: 200, headers: {}, body: null,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

const localA = await consumeRateLimit("198.51.100.10", { limit: 2, scope: "guard-test", windowMs: 60_000 });
const localB = await consumeRateLimit("198.51.100.10", { limit: 2, scope: "guard-test", windowMs: 60_000 });
const localBlocked = await consumeRateLimit("198.51.100.10", { limit: 2, scope: "guard-test", windowMs: 60_000 });
assert.equal(localA.allowed, true);
assert.equal(localA.remaining, 1);
assert.equal(localB.remaining, 0);
assert.equal(localBlocked.allowed, false);
assert.equal(localBlocked.mode, "local");
assert.equal((await consumeRateLimit("198.51.100.11", { limit: 2, scope: "guard-test" })).allowed, true);
assert.equal((await consumeRateLimit("198.51.100.10", { limit: 2, scope: "another-scope" })).allowed, true);

const res = response();
const allowed = await enforceRateLimit({
  headers: { "x-forwarded-for": "203.0.113.8" },
  socket: { remoteAddress: "127.0.0.1" }
}, res, { limit: 1, scope: "guard-header-test" });
assert.equal(allowed, true);
assert.equal(res.headers["X-RateLimit-Mode"], "local");

console.log("Rate-limit guard: local fallback, limits, remaining count, scope isolation and response headers passed.");
