import assert from "node:assert/strict";
import { loadMarketPricing, resetMarketPricingCacheForTests, MARKET_CACHE_KEY } from "../lib/market-pricing.js";

const originalFetch = globalThis.fetch;
const originalUrl = process.env.KV_REST_API_URL;
const originalToken = process.env.KV_REST_API_TOKEN;
const catalog = {
  ok: true,
  checkedAt: new Date(10_000).toISOString(),
  cacheTtlSeconds: 86400,
  providers: [{ id: "porkbun", name: "Porkbun", prices: { com: { registration: "10.00", renewal: "11.00", transfer: "9.00" } } }],
  extensions: ["com"],
  unavailableProviders: 0
};
let redisCalls = [];
try {
  process.env.KV_REST_API_URL = "https://redis.example.test";
  process.env.KV_REST_API_TOKEN = "test-token";
  globalThis.fetch = async (url, options) => {
    redisCalls.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ result: JSON.stringify(catalog) }), { status: 200 });
  };
  resetMarketPricingCacheForTests();
  const cached = await loadMarketPricing({ now: 20_000, fetchImpl: async () => { throw new Error("provider must not be called on cache hit"); } });
  assert.deepEqual(cached, catalog);
  assert.deepEqual(redisCalls[0], ["GET", MARKET_CACHE_KEY]);

  resetMarketPricingCacheForTests();
  redisCalls = [];
  const expired = { ...catalog, checkedAt: new Date(0).toISOString() };
  globalThis.fetch = async () => new Response(JSON.stringify({ result: JSON.stringify(expired) }), { status: 200 });
  let providerCalls = 0;
  const now = 90_000_000;
  const fresh = await loadMarketPricing({
    now,
    fetchImpl: async () => {
      providerCalls += 1;
      return new Response(JSON.stringify({ status: "SUCCESS", pricing: { com: { registration: "10.00", renewal: "11.00", transfer: "9.00" } } }), { status: 200 });
    }
  });
  assert.equal(providerCalls, 1, "expired shared cache must trigger provider refresh");
  assert.equal(fresh.checkedAt, new Date(now).toISOString());
  console.log("Domain Market shared-cache hit, expiry validation and upstream bypass tests passed.");
} finally {
  resetMarketPricingCacheForTests();
  globalThis.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.KV_REST_API_URL; else process.env.KV_REST_API_URL = originalUrl;
  if (originalToken === undefined) delete process.env.KV_REST_API_TOKEN; else process.env.KV_REST_API_TOKEN = originalToken;
}
