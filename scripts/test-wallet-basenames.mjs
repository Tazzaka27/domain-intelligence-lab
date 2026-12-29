import assert from "node:assert/strict";
import handler from "../api/wallet-basenames.js";

const originalFetch = globalThis.fetch;
const envNames = ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
const originalEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]));
for (const name of envNames) delete process.env[name];

const address = "0xf5ec99213da53e3b216e24aa2de3e97906003597";
const tokenId = "56775527079647183516830006764246471937650230888074457858746608189231519037631";
const makeRes = () => ({
  statusCode: 200, headers: {}, body: null,
  setHeader(name, value) { this.headers[name] = value; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
});
const makeReq = (query, method = "GET", ip = "192.0.2.140") => ({
  method, query, headers: { "x-forwarded-for": ip }, socket: { remoteAddress: ip }
});
const response = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status, headers: { "Content-Type": "application/json" }
});
const tokenItem = (owner = address) => ({
  id: tokenId,
  token_type: "ERC-721",
  metadata: { name: "tazzakaalbukhori.base.eth", nameExpires: 1792157637 },
  owner: { hash: owner }
});

try {
  const invalid = makeRes();
  await handler(makeReq({ address: "invalid" }), invalid);
  assert.equal(invalid.statusCode, 400);

  const invalidCursor = makeRes();
  await handler(makeReq({ address, cursor: "not valid!" }, "GET", "192.0.2.141"), invalidCursor);
  assert.equal(invalidCursor.statusCode, 400);

  const method = makeRes();
  await handler(makeReq({ address }, "POST", "192.0.2.142"), method);
  assert.equal(method.statusCode, 405);
  assert.equal(method.headers.Allow, "GET");

  let requestedUrl;
  globalThis.fetch = async url => {
    requestedUrl = new URL(url);
    return response({ items: [tokenItem()], next_page_params: null });
  };
  const found = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.143"), found);
  assert.equal(found.statusCode, 200);
  assert.equal(found.body.items.length, 1);
  assert.equal(found.body.items[0].name, "tazzakaalbukhori.base.eth");
  assert.equal(found.body.items[0].tokenId, tokenId);
  assert.equal(found.body.items[0].holder, address);
  assert.equal(found.body.items[0].expiryStatus, "expired");
  assert.equal(requestedUrl.origin, "https://base.blockscout.com");
  assert.equal(requestedUrl.searchParams.get("holder_address_hash"), address);
  assert.match(requestedUrl.pathname, /\/tokens\/0x03c4738ee98ae44591e1a4a4f3cab6641d95dd9a\/instances$/);

  const cursor = btoa(JSON.stringify({ token_id: tokenId, items_count: 50 })).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
  globalThis.fetch = async url => {
    requestedUrl = new URL(url);
    return response({ items: [tokenItem()], next_page_params: null });
  };
  const paged = makeRes();
  await handler(makeReq({ address, cursor }, "GET", "192.0.2.147"), paged);
  assert.equal(paged.statusCode, 200);
  assert.equal(requestedUrl.searchParams.get("token_id"), tokenId);
  assert.equal(requestedUrl.searchParams.get("holder_address_hash"), address);

  globalThis.fetch = async url => {
    requestedUrl = new URL(url);
    return response({ items: [tokenItem("0x0000000000000000000000000000000000000001")] });
  };
  const mismatch = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.144"), mismatch);
  assert.equal(mismatch.statusCode, 200);
  assert.equal(mismatch.body.items.length, 0);

  globalThis.fetch = async () => response({ error: "upstream down" }, 503);
  const upstream = makeRes();
  await handler(makeReq({ address }, "GET", "192.0.2.145"), upstream);
  assert.equal(upstream.statusCode, 502);
  assert.equal(upstream.body.status, "unavailable");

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
    await handler(makeReq({ address }, "GET", "192.0.2.146"), timeout);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  assert.equal(timeout.statusCode, 502);
  assert.match(timeout.body.error, /timed out/i);

  console.log("DomainScope Basenames token-holder tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  for (const name of envNames) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
}
