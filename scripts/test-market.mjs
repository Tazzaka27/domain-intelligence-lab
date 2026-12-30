import assert from "node:assert/strict";
import { fetchPorkbunPricing, normalizePorkbunPricing, PORKBUN_PRICING_URL } from "../lib/market-providers/porkbun.js";
import { loadMarketPricing, MARKET_CACHE_TTL_MS } from "../lib/market-pricing.js";
import { renderMarketDetail, renderMarketSitemap } from "../lib/market-pages.js";

const payload = {
  status: "SUCCESS",
  pricing: {
    com: { registration: "11.08", renewal: "11.08", transfer: "11.08" },
    dev: { registration: "12.00", renewal: "16.00", transfer: "12.00" },
    "eu.com": { registration: "5.00", renewal: "8.00", transfer: "5.00" },
    unsupported: { registration: "not-a-price", renewal: null, transfer: null },
    "77": { registration: "1.00", renewal: "1.00", transfer: "1.00" },
    uk: { registration: "5.00", renewal: "5.00", transfer: "0.00" }
  }
};
const provider = normalizePorkbunPricing(payload, { now: 1000 });
assert.equal(provider.currency, "USD");
assert.equal(provider.prices.com.registration, "11.08");
assert.equal(provider.prices.com.renewal, "11.08");
assert.equal(provider.prices.com.transfer, "11.08");
assert.equal(provider.prices.unsupported, undefined);
assert.equal(provider.prices["77"], undefined);
assert.equal(provider.prices.uk.registration, "5.00");
assert.equal(provider.prices.uk.transfer, null, "Unpublished .uk transfer sentinel must remain not listed");
assert.equal(provider.prices["eu.com"].registration, "5.00");

let calls = 0;
const fetchImpl = async (url, options) => {
  calls += 1;
  const parsedUrl = new URL(url);
  assert.equal(parsedUrl.origin + parsedUrl.pathname, PORKBUN_PRICING_URL);
  assert.equal(parsedUrl.searchParams.get("tlds"), "com,net,org,xyz,io,ai,dev,app,me,co,online,site,shop,tech,info,biz,us,uk,ca,eu");
  assert.equal(options.method, "GET");
  return { ok: true, json: async () => payload };
};
const catalog = await loadMarketPricing({ fetchImpl, now: 10_000 });
assert.equal(calls, 1);
assert.ok(catalog.extensions.includes("com"));
assert.ok(catalog.extensions.includes("eu.com"));
assert.equal(catalog.providers[0].prices.dev.renewal, "16.00");
await loadMarketPricing({ fetchImpl, now: 10_001 });
assert.equal(calls, 1, "catalog should use the in-memory 24-hour cache");
await loadMarketPricing({ fetchImpl, now: 10_000 + MARKET_CACHE_TTL_MS + 1 });
assert.equal(calls, 2, "catalog should refresh after 24 hours");

let captured = false;
const fetched = await fetchPorkbunPricing({
  now: 50,
  fetchImpl: async (_url, options) => {
    captured = options.method === "GET" && options.body === undefined;
    return { ok: true, json: async () => payload };
  }
});
assert.equal(captured, true);
assert.equal(fetched.checkedAt, new Date(50).toISOString());

assert.throws(() => normalizePorkbunPricing({ status: "ERROR", pricing: {} }), /invalid pricing response/i);
assert.throws(() => normalizePorkbunPricing({ status: "SUCCESS", pricing: {} }), /usable domain prices/i);

const detail = renderMarketDetail({
  extension: "com",
  provider: catalog.providers[0],
  price: catalog.providers[0].prices.com,
  ianaRecord: {
    name: "com",
    status: "active",
    type: "generic",
    manager: { organization: "Registry & Co" },
    nameservers: [{ name: "a.gtld-servers.net" }],
    last_updated: "2026-01-01"
  }
});
assert.match(detail, /Domain Market Review: \.com Registration/);
assert.doesNotMatch(detail, />Market<\/a>/, "Server-rendered TLD page must not retain the legacy Market navigation label");
assert.match(detail, /href="\/market\.html" aria-current="page">Market Review<\/a>/,
  "Server-rendered TLD navigation must use the exact Domain Market Review label");
assert.match(detail, /\.com domain prices/);
assert.match(detail, /\$11\.08/);
assert.match(detail, /Registry &amp; Co/);
assert.match(detail, /\/tld\/com/);
assert.match(detail, /Premium/);
assert.match(detail, /does not register domains/);

const noIana = renderMarketDetail({
  extension: "eu.com",
  provider: catalog.providers[0],
  price: catalog.providers[0].prices["eu.com"]
});
const ukDetail = renderMarketDetail({
  extension: "uk",
  provider: catalog.providers[0],
  price: provider.prices.uk
});
assert.match(ukDetail, /Not listed/, "Unpublished .uk transfer must use the documented not-listed label");
assert.equal(ukDetail.includes("<strong>Not listed</strong><small>USD</small>"), false,
  "An unavailable price must not display a USD unit");
assert.match(noIana, /No matching IANA root-zone record/);
assert.doesNotMatch(noIana, /\/tld\/eu\.com/);

const sitemap = renderMarketSitemap(catalog);
assert.match(sitemap, /\/market\/com/);
assert.match(sitemap, /\/market\/eu\.com/);
assert.match(sitemap, /<urlset/);
console.log("Domain Market provider, normalization, 24-hour cache, SSR detail and sitemap tests passed.");
