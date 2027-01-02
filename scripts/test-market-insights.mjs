import assert from "node:assert/strict";
import {
  loadDomaMarketInsights,
  MARKET_INSIGHTS_CACHE_TTL_MS,
  normalizeDomaMarketActivities,
  resetMarketInsightsCacheForTests
} from "../lib/market-insights.js";

const now = Date.parse("2026-12-30T12:00:00.000Z");
const payload = {
  data: {
    totalItems: 13,
    items: [
      { id: "1", name: "alpha.doma", type: "SALE", timestamp: "2026-12-30T11:50:00.000Z", priceUsd: 120, networkId: "eip155:97477" },
      { id: "2", name: "alpha.doma", type: "LISTING", timestamp: "2026-12-30T11:40:00.000Z" },
      { id: "3", tokenId: "beta.xyz", type: "TRANSFER", timestamp: "2026-12-29T10:00:00.000Z" },
      { id: "4", domainName: "gamma.eth", type: "MINT", timestamp: "2026-12-28T10:00:00.000Z" },
      { id: "5", name: "too-old.eth", type: "SALE", timestamp: "2026-12-20T10:00:00.000Z" },
      { id: "6", name: "not-a-domain", type: "SALE", timestamp: "2026-12-30T10:00:00.000Z" },
      { id: "7", name: "no-time.eth", type: "SALE" },
      { id: "8", name: "boundary.xyz", type: "MINT", timestamp: "2026-12-23T12:30:00.000Z" },
      { id: "9", name: "nazis.xyz", type: "SALE", timestamp: "2026-12-30T11:55:00.000Z" }
    ]
  }
};

const graphqlNormalized = normalizeDomaMarketActivities({
  data: { tokenActivities: { items: payload.data.items, totalCount: 13 } }
}, { now, windowDays: 7 });
assert.equal(graphqlNormalized.sampleSize, 5);
assert.equal(graphqlNormalized.totalItems, 13);
assert.equal(graphqlNormalized.excludedActivityCount, 1);

const normalized = normalizeDomaMarketActivities(payload, { now, windowDays: 7 });
assert.equal(normalized.sampleSize, 5);
assert.equal(normalized.distinctNames, 4);
assert.equal(normalized.trending[0].name, "alpha.doma");
assert.equal(normalized.trending[0].eventCount, 2);
assert.equal(normalized.trending[0].latestPriceUsd, 120);
assert.equal(normalized.trending[0].lastActivity, "2026-12-30T11:50:00.000Z");
assert.equal(normalized.recent[0].name, "alpha.doma");
assert.equal(normalized.recent[0].priceUsd, 120);
assert.equal(normalized.recent[0].networkId, "eip155:97477");
assert.deepEqual(normalized.insights.topSuffix, { suffix: "doma", eventCount: 2 });
assert.equal(normalized.insights.dailyActivity.length, 8);
assert.equal(normalized.insights.dailyActivity.reduce((sum, day) => sum + day.count, 0), normalized.sampleSize,
  "UTC daily buckets must include the partial first day in the rolling seven-day window");
assert.equal(normalized.totalItems, 13);
assert.equal(normalized.excludedActivityCount, 1);
assert.equal(normalized.recent.some(item => item.name === "nazis.xyz"), false, "restricted names must not appear in recent activity");
assert.equal(normalized.trending.some(item => item.name === "nazis.xyz"), false, "restricted names must not appear in trending");
assert.match(normalized.methodology, /not search demand/);
const restrictedOnly = normalizeDomaMarketActivities({ data: { items: [{ name: "nazis.xyz", type: "SALE", timestamp: "2026-12-30T11:55:00.000Z" }] } }, { now, windowDays: 7 });
assert.equal(restrictedOnly.sampleSize, 0);
assert.equal(restrictedOnly.excludedActivityCount, 1, "a fully filtered feed must be distinguished from an upstream outage");

resetMarketInsightsCacheForTests();
let calls = 0;
let requestUrl;
let requestHeaders;
let requestBody;
const fetchImpl = async (url, options) => {
  calls += 1;
  requestUrl = new URL(url);
  requestHeaders = options.headers;
  requestBody = JSON.parse(options.body);
  assert.equal(options.method, "POST");
  return { ok: true, json: async () => ({ data: { tokenActivities: { totalCount: 13, items: payload.data.items } } }) };
};
const loaded = await loadDomaMarketInsights({ apiKey: "test-key", fetchImpl, now });
assert.equal(loaded.sampleSize, 5);
assert.equal(calls, 1);
assert.equal(requestUrl.pathname, "/graphql");
assert.match(requestBody.query, /tokenActivities/);
assert.equal(requestBody.variables.take, 100);
assert.equal(requestBody.variables.skip, 0);
assert.ok(requestBody.variables.fromDate);
assert.equal(requestHeaders["Api-Key"], "test-key");
assert.equal(requestHeaders["Content-Type"], "application/json");
await loadDomaMarketInsights({ apiKey: "test-key", fetchImpl, now: now + 1000 });
assert.equal(calls, 1, "Doma activity source should use the short cache");
await loadDomaMarketInsights({ apiKey: "test-key", fetchImpl, now: now + MARKET_INSIGHTS_CACHE_TTL_MS + 1 });
assert.equal(calls, 2, "Doma activity source should refresh after its cache TTL");
resetMarketInsightsCacheForTests();

await assert.rejects(
  loadDomaMarketInsights({ apiKey: "", fetchImpl, now }),
  /not configured/i
);
await assert.rejects(
  loadDomaMarketInsights({
    apiKey: "test-key",
    now,
    fetchImpl: async () => ({ ok: true, json: async () => ({ data: { items: [] } }) })
  }),
  /no usable domain activity records/i
);
resetMarketInsightsCacheForTests();

console.log("Domain Market Doma activity normalization, ranking, insights, source authentication and cache tests passed.");
