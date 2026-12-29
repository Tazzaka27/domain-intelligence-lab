import assert from "node:assert/strict";
import handler from "../api/wallet-names.js";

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
const makeReq = (query, method = "GET", ip = "192.0.2.90") => ({
  method, query, headers: { "x-forwarded-for": ip }, socket: { remoteAddress: ip }
});
const response = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status, headers: { "Content-Type": "application/json" }
});

try {
  const invalidAddress = makeRes();
  await handler(makeReq({ address: "bad" }), invalidAddress);
  assert.equal(invalidAddress.statusCode, 400);
  assert.equal(invalidAddress.headers["Cache-Control"], "no-store");

  const invalidRelation = makeRes();
  await handler(makeReq({ address, relation: "registrant" }, "GET", "192.0.2.91"), invalidRelation);
  assert.equal(invalidRelation.statusCode, 400);

  const invalidPageSize = makeRes();
  await handler(makeReq({ address, page_size: "100" }, "GET", "192.0.2.92"), invalidPageSize);
  assert.equal(invalidPageSize.statusCode, 400);

  const repeatedAddress = makeRes();
  await handler(makeReq({ address: [address, address] }, "GET", "192.0.2.95"), repeatedAddress);
  assert.equal(repeatedAddress.statusCode, 400);

  const oversizedCursor = makeRes();
  await handler(makeReq({ address, cursor: "x".repeat(1025) }, "GET", "192.0.2.96"), oversizedCursor);
  assert.equal(oversizedCursor.statusCode, 400);

  const methodNotAllowed = makeRes();
  await handler(makeReq({ address }, "POST", "192.0.2.93"), methodNotAllowed);
  assert.equal(methodNotAllowed.statusCode, 405);
  assert.equal(methodNotAllowed.headers.Allow, "GET");

  let requestedUrl;
  globalThis.fetch = async url => {
    requestedUrl = new URL(url);
    return response({
      data: [{ name: "sample.eth", namespace: "ens", owner: address.toLowerCase() }],
      page: { next_cursor: "next-page" },
      meta: { as_of: { "1": { block_number: "123" } } }
    });
  };
  const success = makeRes();
  await handler(makeReq({ address, relation: "owner", page_size: "10", cursor: "prev-page" }), success);
  assert.equal(success.statusCode, 200);
  assert.equal(success.body.ok, true);
  assert.equal(success.body.items[0].name, "sample.eth");
  assert.equal(success.body.relation, "owner");
  assert.equal(success.headers["Cache-Control"], "s-maxage=30, stale-while-revalidate=120");
  assert.equal(requestedUrl.pathname, "/v2/addresses/" + address.toLowerCase() + "/names");
  assert.equal(requestedUrl.searchParams.get("relation"), "owner");
  assert.equal(requestedUrl.searchParams.get("page_size"), "10");
  assert.equal(requestedUrl.searchParams.get("cursor"), "prev-page");

  globalThis.fetch = async () => response({ data: [null] });
  const malformedItems = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.97"), malformedItems);
  assert.equal(malformedItems.statusCode, 502);
  assert.equal(malformedItems.body.status, "unavailable");
  assert.equal(malformedItems.headers["Cache-Control"], "no-store");

  globalThis.fetch = async () => response({ error: "not found" }, 404);
  const upstreamFailure = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.94"), upstreamFailure);
  assert.equal(upstreamFailure.statusCode, 502);
  assert.equal(upstreamFailure.body.status, "unavailable");
  assert.equal(upstreamFailure.headers["Cache-Control"], "no-store");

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
    await handler(makeReq({ address }, "GET", "192.0.2.98"), timeout);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  assert.equal(timeout.statusCode, 502);
  assert.match(timeout.body.error, /timed out/i);

  console.log("DomainScope Wallet name lookup tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  for (const name of envNames) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
}
