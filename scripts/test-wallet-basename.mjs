import assert from "node:assert/strict";
import handler from "../api/wallet-basename.js";

const originalFetch = globalThis.fetch;
const envNames = ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
const originalEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
for (const name of envNames) delete process.env[name];

const address = "0xf5ec99213dA53E3b216e24aa2de3E97906003597";
const makeRes = () => ({
  statusCode: 200, headers: {}, body: null,
  setHeader(name, value) { this.headers[name] = value; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
});
const makeReq = (query, method = "GET", ip = "192.0.2.120") => ({
  method, query, headers: { "x-forwarded-for": ip }, socket: { remoteAddress: ip }
});
const response = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status, headers: { "Content-Type": "application/json" }
});

try {
  const invalid = makeRes();
  await handler(makeReq({ address: "invalid" }), invalid);
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.headers["Cache-Control"], "no-store");

  const method = makeRes();
  await handler(makeReq({ address }, "POST", "192.0.2.121"), method);
  assert.equal(method.statusCode, 405);
  assert.equal(method.headers.Allow, "GET");

  let requestedUrl;
  globalThis.fetch = async url => {
    requestedUrl = new URL(url);
    return response({
      address: address.toLowerCase(),
      identity: "tazzakaalbukhori.base.eth",
      displayName: "tazzakaalbukhori.base.eth",
      avatar: null,
      createdAt: "2025-10-16T07:33:57.000Z"
    });
  };
  const found = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.122"), found);
  assert.equal(found.statusCode, 200);
  assert.equal(found.body.status, "profile_indexed");
  assert.equal(found.body.basename.name, "tazzakaalbukhori.base.eth");
  assert.equal(found.body.verification, "provider_profile_only");
  assert.equal(found.body.scope, "primary_basename_only");
  assert.equal(requestedUrl.origin, "https://api.web3.bio");
  assert.equal(requestedUrl.pathname, "/profile/basenames/" + address.toLowerCase());

  globalThis.fetch = async () => response({
    address: "0x0000000000000000000000000000000000000001",
    identity: "spoofed.base.eth"
  });
  const mismatch = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.123"), mismatch);
  assert.equal(mismatch.statusCode, 200);
  assert.equal(mismatch.body.status, "not_found");
  assert.equal(mismatch.body.basename, null);

  globalThis.fetch = async () => response({ error: "upstream error" }, 503);
  const upstream = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.124"), upstream);
  assert.equal(upstream.statusCode, 502);
  assert.equal(upstream.body.status, "unavailable");

  globalThis.fetch = async () => { throw new TypeError("network down"); };
  const unavailable = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.125"), unavailable);
  assert.equal(unavailable.statusCode, 502);
  assert.equal(unavailable.body.status, "unavailable");

  globalThis.fetch = async (_url, options) => new Promise((_, reject) => {
    options.signal.addEventListener("abort", () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      reject(error);
    }, { once: true });
  });
  const timeout = makeRes();
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, _delay) => realSetTimeout(fn, 0);
  try {
    await handler(makeReq({ address }, "GET", "192.0.2.126"), timeout);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  assert.equal(timeout.statusCode, 502);
  assert.match(timeout.body.error, /timed out/i);

  console.log("DomainScope primary Basename profile tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  for (const name of envNames) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
}
