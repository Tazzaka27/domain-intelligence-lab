import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizePorkbunPricing } from "../lib/market-providers/porkbun.js";
import { renderMarketDetail, renderMarketIndex, renderMarketError } from "../lib/market-pages.js";
import { renderTldError } from "../lib/tld-pages.js";

const prices = {};
for (let i = 0; i < 125; i++) {
  const suffix = String.fromCharCode(97 + Math.floor(i / 676), 97 + Math.floor(i / 26) % 26, 97 + i % 26);
  prices["x" + suffix] = { registration: "8.00", renewal: "9.00", transfer: "7.00" };
}
prices["com.au"] = { registration: "12.00", renewal: "14.00", transfer: "12.00" };
prices["xn--p1ai"] = { registration: "5.00", renewal: "6.00", transfer: "5.00" };
const provider = normalizePorkbunPricing({ status: "SUCCESS", pricing: prices }, { now: 1000 });
assert.equal(Object.keys(provider.prices).length, 127, "all valid priced entries, including multi-label and IDN suffixes, are retained");
assert.ok(provider.prices["com.au"]);
assert.ok(provider.prices["xn--p1ai"]);

const catalog = { providers: [provider], extensions: Object.keys(provider.prices).sort(), checkedAt: new Date(1000).toISOString() };
const directory = renderMarketIndex(catalog);
for (const ext of ["com.au", "xn--p1ai", "xaaa"]) assert.ok(directory.includes('href="/market/' + ext + '"'), "server directory includes " + ext);
assert.match(directory, /Browse alphabetically/);
assert.match(directory, /letter-A/);
assert.match(directory, /127 extensions/);

const detail = renderMarketDetail({
  extension: "com.au", price: provider.prices["com.au"], provider,
  extensions: catalog.extensions,
  ianaRecord: { status: "active", type: "country-code", manager: { organization: "Registry" }, nameservers: [{ name: "ns1.example" }] }
});
assert.match(detail, /yourname\.com\.au/);
assert.match(detail, /Nearby extensions/);
assert.match(detail, /href="\/market\//);
assert.match(detail, /href="\/tld\/com\.au"/);
assert.match(detail, /does not register domains/);

const idn = renderMarketDetail({ extension: "xn--p1ai", price: provider.prices["xn--p1ai"], provider, extensions: catalog.extensions });
assert.match(idn, /yourname\.xn--p1ai/);

assert.match(renderMarketError(404, "Not found", "No price"), /Return to Market Review/);
assert.match(renderTldError(503, "Unavailable", "IANA offline"), /Browse TLD directory/);

const porkbun = await readFile("lib/market-providers/porkbun.js", "utf8");
const pricingCache = await readFile("lib/market-pricing.js", "utf8");
const ui = await readFile("assets/market.js", "utf8");
const html = await readFile("market.html", "utf8");
const marketApi = await readFile("api/market-pricing.js", "utf8");
const sitemapApi = await readFile("api/market-sitemap.js", "utf8");
const insightsApi = await readFile("api/market-insights.js", "utf8");
const ecosystem = await readFile("api/domain-ecosystem.js", "utf8");
const tldApi = await readFile("api/tld-pages.js", "utf8");
assert.match(porkbun, /new URL\(PORKBUN_PRICING_URL\)/);
assert.doesNotMatch(porkbun, /searchParams\.set\(["']tlds["']/);
assert.match(porkbun, /timeoutMs = 45000/);
assert.match(pricingCache, /KV_REST_API_URL/);
assert.match(pricingCache, /domainscope:market:pricing:v1/);
assert.match(pricingCache, /checkedAt \+ MARKET_CACHE_TTL_MS/);
assert.match(ui, /Object\.keys\(provider\.prices\)/);
assert.match(ui, /PAGE_SIZE = 60/);
assert.match(ui, /extensionSearch\?\.addEventListener/);
assert.match(html, /href="\/market\/">Browse the complete server-rendered extension directory/);
assert.match(html, /id="market-extension-search"/);
assert.match(html, /id="market-extension-pagination"/);
assert.match(marketApi, /scope: "market-pricing"/);
assert.match(sitemapApi, /scope: "market-sitemap"/);
assert.match(insightsApi, /scope: "market-insights-refresh"/);
assert.match(insightsApi, /windowMs: 60_000/);
assert.match(ecosystem, /Promise\.allSettled\(tasks\)/);
assert.match(ecosystem, /partial: settled\.some/);
assert.match(tldApi, /renderTldError/);
assert.match(tldApi, /Cache-Control", "no-store"/);
console.log("Domain Market Stage 1 tests passed: full Porkbun catalog, nested/IDN extensions, crawlable A-Z links, pagination, related pages, registrar URL, error/cache handling, refresh throttling and partial ecosystem results.");
