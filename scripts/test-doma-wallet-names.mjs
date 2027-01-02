import assert from "node:assert/strict";
import walletNamesHandler from "../api/doma-wallet-names.js";

const originalFetch = globalThis.fetch;
const originalApiKey = process.env.DOMA_API_KEY;
process.env.DOMA_API_KEY = "test-only-key";
const address = "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3";
const caip = "eip155:97477:" + address.toLowerCase();

function response(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
function makeRes() {
  return {
    statusCode: 200, headers: {}, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
async function call(query, ip = "198.51.100.71", method = "GET") {
  const res = makeRes();
  await walletNamesHandler({ method, query, headers: { "x-forwarded-for": ip } }, res);
  return res;
}

try {
  let captured = null;
  let page = {
    items: [
      { name: "alpha.doma", expiresAt: "2027-08-01T00:00:00.000Z", claimedBy: caip, isFractionalized: false, activeOffersCount: 0 },
      { name: "beta.doma", expiresAt: "2026-01-01T00:00:00.000Z", claimedBy: "eip155:97477:0x0000000000000000000000000000000000000001", isFractionalized: true, activeOffersCount: 2 }
    ],
    totalCount: 12, pageSize: 10, currentPage: 1, totalPages: 2, hasPreviousPage: false, hasNextPage: true
  };
  globalThis.fetch = async (_url, init) => {
    captured = JSON.parse(init.body);
    return response({ data: { names: page } });
  };

  let result = await call({ address, take: "10", skip: "0" });
  assert.equal(result.statusCode, 200);
  assert.equal(captured.variables.addresses[0], caip);
  assert.equal(captured.variables.take, 10);
  assert.equal(captured.variables.skip, 0);
  assert.match(captured.query, /ownedBy:\s*\$addresses/);
  assert.match(captured.query, /claimStatus:\s*CLAIMED/);
  assert.equal(result.body.items.length, 2);
  assert.equal(result.body.items[0].claimedBy, caip);
  assert.equal(Object.hasOwn(result.body.items[1], "ownerMatch"), false, "claimedBy must not be treated as a current-owner cross-check.");
  assert.equal(result.body.page.totalCount, 12);
  assert.equal(result.body.page.hasNextPage, true);
  assert.equal(result.body.sourceQuery, "names(ownedBy, claimStatus: CLAIMED)");

  result = await call({ address: "eip155:97477:" + address, take: "25", skip: "10" }, "198.51.100.72");
  assert.equal(result.statusCode, 200);
  assert.equal(captured.variables.addresses[0], caip);
  assert.equal(captured.variables.take, 25);
  assert.equal(captured.variables.skip, 10);

  result = await call({ address: "eip155:1:" + address }, "198.51.100.73");
  assert.equal(result.statusCode, 400);
  result = await call({ address: "not-a-wallet" }, "198.51.100.74");
  assert.equal(result.statusCode, 400);
  result = await call({ address: [address] }, "198.51.100.75");
  assert.equal(result.statusCode, 400);
  result = await call({ address, take: "100" }, "198.51.100.76");
  assert.equal(result.statusCode, 200);
  assert.equal(captured.variables.take, 25);

  globalThis.fetch = async () => response({ errors: [{ message: "upstream failed" }] });
  result = await call({ address }, "198.51.100.77");
  assert.equal(result.statusCode, 502);
  assert.equal(result.body.status, "unavailable");

  const savedKey = process.env.DOMA_API_KEY;
  delete process.env.DOMA_API_KEY;
  result = await call({ address }, "198.51.100.78");
  assert.equal(result.statusCode, 500);
  process.env.DOMA_API_KEY = savedKey;
} finally {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.DOMA_API_KEY;
  else process.env.DOMA_API_KEY = originalApiKey;
}

console.log("Doma wallet-owned names API tests passed.");