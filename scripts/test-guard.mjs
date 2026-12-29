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

const limitedRes1 = response();
const limitedReq = {
  headers: { "x-forwarded-for": "203.0.113.9" },
  socket: { remoteAddress: "127.0.0.1" }
};
assert.equal(await enforceRateLimit(limitedReq, limitedRes1, { limit: 1, scope: "guard-429-test" }), true);
const limitedRes2 = response();
assert.equal(await enforceRateLimit(limitedReq, limitedRes2, { limit: 1, scope: "guard-429-test" }), false);
assert.equal(limitedRes2.statusCode, 429);
assert.equal(limitedRes2.headers["Cache-Control"], "no-store");
assert.ok(Number(limitedRes2.headers["Retry-After"]) > 0);
assert.equal(limitedRes2.body?.ok, false);


const previousFetch = globalThis.fetch;
const previousUrl = process.env.UPSTASH_REDIS_REST_URL;
const previousToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const redisCounters = new Map();
let sawAtomicEval = false;
process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
globalThis.fetch = async (url, init) => {
  assert.equal(url, "https://redis.example.test");
  assert.equal(init.headers.Authorization, "Bearer test-token");
  const command = JSON.parse(init.body);
  assert.equal(command[0], "EVAL");
  assert.match(command[1], /redis\.call\('INCR'/);
  assert.match(command[1], /redis\.call\('PEXPIRE'/);
  sawAtomicEval = true;
  const key = command[3];
  const count = (redisCounters.get(key) || 0) + 1;
  redisCounters.set(key, count);
  return { ok: true, async json() { return { result: count }; } };
};
const sharedOne = await consumeRateLimit("192.0.2.25", { limit: 2, scope: "shared-test", windowMs: 60_000 });
const sharedTwo = await consumeRateLimit("192.0.2.25", { limit: 2, scope: "shared-test", windowMs: 60_000 });
const sharedBlocked = await consumeRateLimit("192.0.2.25", { limit: 2, scope: "shared-test", windowMs: 60_000 });
assert.equal(sawAtomicEval, true);
assert.equal(sharedOne.mode, "shared");
assert.equal(sharedOne.remaining, 1);
assert.equal(sharedTwo.remaining, 0);
assert.equal(sharedBlocked.allowed, false);

globalThis.fetch = async () => { throw new Error("Redis unavailable"); };
const fallback = await consumeRateLimit("192.0.2.26", { limit: 2, scope: "redis-down-test", windowMs: 60_000 });
assert.equal(fallback.allowed, true);
assert.equal(fallback.mode, "local");

globalThis.fetch = previousFetch;
if (previousUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
else process.env.UPSTASH_REDIS_REST_URL = previousUrl;
if (previousToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
else process.env.UPSTASH_REDIS_REST_TOKEN = previousToken;

console.log("Rate-limit guard: local fallback, shared atomic counter, Redis-down fallback, limits, scope isolation and headers passed.");
