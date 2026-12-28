import assert from "node:assert/strict";
import walletHandler from "../api/doma-wallet.js";
import activityHandler from "../api/doma-wallet-activity.js";

const originalFetch = globalThis.fetch;
const originalApiKey = process.env.DOMA_API_KEY;
process.env.DOMA_API_KEY = "test-only-key";

function makeResponse(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" }
  });
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

async function call(handler, query, ip) {
  const res = makeRes();
  await handler({
    method: "GET",
    query,
    headers: { "x-forwarded-for": ip }
  }, res);
  return res;
}

try {
  let profileData = {
    all: { totalCount: 1261 },
    defi: { totalCount: 99 },
    marketplace: { totalCount: 1111 },
    transfers: { totalCount: 4 },
    leaderboard: null,
    walletLevels: []
  };
  globalThis.fetch = async () => makeResponse({ data: profileData });
  let response = await call(walletHandler, { address: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3" }, "198.51.100.11");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.activityBreakdown, { defi: 99, marketplace: 1111, transfers: 4 });
  assert.deepEqual(response.body.activityBreakdownDetails, {
    status: "partial",
    categorizedTotal: 1214,
    uncategorized: 47,
    overlap: "not_verified",
    note: "A positive arithmetic remainder is not categorized. Category overlap has not been verified, so this is not a complete activity taxonomy."
  });
  assert.equal(response.body.chainScope.requestedChainId, "eip155:97477");

  profileData = {
    all: { totalCount: 10 },
    defi: { totalCount: 6 },
    marketplace: { totalCount: 6 },
    transfers: { totalCount: 0 },
    leaderboard: null,
    walletLevels: []
  };
  response = await call(walletHandler, { address: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3" }, "198.51.100.12");
  assert.equal(response.body.activityBreakdownDetails.status, "inconsistent");
  assert.equal(response.body.activityBreakdownDetails.uncategorized, null);

  profileData = {
    all: { totalCount: 0 },
    defi: { totalCount: 0 },
    marketplace: { totalCount: 0 },
    transfers: { totalCount: 0 },
    leaderboard: null,
    walletLevels: []
  };
  response = await call(walletHandler, { address: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3" }, "198.51.100.13");
  assert.equal(response.body.activityBreakdownDetails.status, "totals_match");
  assert.equal(response.body.activityBreakdownDetails.uncategorized, 0);

  profileData = {
    all: { totalCount: 10 },
    defi: { totalCount: null },
    marketplace: { totalCount: 4 },
    transfers: { totalCount: 1 },
    leaderboard: null,
    walletLevels: []
  };
  response = await call(walletHandler, { address: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3" }, "198.51.100.14");
  assert.equal(response.body.activityBreakdownDetails.status, "unavailable");

  const scalar = name => ({ name, args: [], type: { kind: "SCALAR", name: "String" } });
  const objectType = name => ({ kind: "OBJECT", name });
  const listOf = name => ({ kind: "LIST", name: null, ofType: objectType(name) });
  const schema = {
    Query: {
      name: "Query", kind: "OBJECT",
      fields: [{
        name: "userActivities", args: [],
        type: { kind: "NON_NULL", name: null, ofType: objectType("UserActivitiesConnection") }
      }]
    },
    UserActivitiesConnection: {
      name: "UserActivitiesConnection", kind: "OBJECT",
      fields: [
        { name: "items", args: [], type: listOf("Activity") },
        scalar("totalCount"), scalar("pageSize"), scalar("currentPage"),
        scalar("totalPages"), scalar("hasPreviousPage"), scalar("hasNextPage")
      ]
    },
    Activity: {
      name: "Activity", kind: "OBJECT",
      fields: [
        scalar("originAddress"), scalar("buyer"), scalar("seller"),
        { name: "payment", args: [], type: objectType("Payment") },
        scalar("amountUsd"), scalar("txHash"), scalar("id")
      ]
    },
    Payment: {
      name: "Payment", kind: "OBJECT",
      fields: [scalar("price"), scalar("currencySymbol"), scalar("decimals"), scalar("usdValue")]
    }
  };
  const hash = "0xb5ea0dfb29913799b3ee80e9631cc40c46f8e18cad155b75d98c4c3de7c6e331";
  const activityItems = [
    {
      __typename: "UserMarketplaceListingActivity",
      id: "listing-1",
      originAddress: "eip155:8453:0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3",
      seller: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3",
      buyer: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3",
      payment: { price: "10742000000", currencySymbol: "USDC", decimals: 6, usdValue: null },
      amountUsd: null,
      txHash: hash
    },
    {
      __typename: "PoolSwapActivity",
      id: "swap-2",
      originAddress: "eip155:97477:0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3",
      buyer: null,
      seller: null,
      payment: null,
      amountUsd: null,
      txHash: hash
    }
  ];
  globalThis.fetch = async (_url, init) => {
    const request = JSON.parse(init.body);
    if (request.variables?.name) {
      const inspected = schema[request.variables.name] || null;
      return makeResponse({ data: { inspected } });
    }
    return makeResponse({
      data: {
        userActivities: {
          items: activityItems,
          totalCount: 2,
          pageSize: 50,
          currentPage: 1,
          totalPages: 1,
          hasPreviousPage: false,
          hasNextPage: false
        }
      }
    });
  };

  response = await call(activityHandler, {
    address: "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3",
    take: "10",
    skip: "0",
    summary: "true"
  }, "198.51.100.21");
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.activities.length, 2);
  assert.equal(response.body.activities[0].buyer, activityItems[0].buyer, "Upstream buyer must be preserved.");
  assert.equal(response.body.activities[0].domainscope.kind, "listing");
  assert.equal(response.body.activities[0].domainscope.buyerConfirmed, false);
  assert.equal(response.body.activities[0].domainscope.price.amount, null);
  assert.deepEqual(response.body.pageChainIds, ["eip155:8453", "eip155:97477"]);
  assert.equal(response.body.volumeSummary.complete, true);
  assert.equal(response.body.volumeSummary.activityTypeCounts.listing, 1);
  assert.equal(response.body.volumeSummary.activityTypeCounts.swap, 1);
  assert.equal(response.body.volumeSummary.unpricedSwapCount, 1);
  assert.equal(response.body.activities[0].txHash, response.body.activities[1].txHash,
    "Records sharing a transaction hash must both be preserved.");

  console.log("DomainScope wallet endpoint tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.DOMA_API_KEY;
  else process.env.DOMA_API_KEY = originalApiKey;
}
