import assert from "node:assert/strict";
import { renderMarketDetail } from "../lib/market-pages.js";
import { renderTldDetail } from "../lib/tld-pages.js";

const item = { name: "dot", status: "active", type: "generic", manager: { organization: "Test Registry" }, nameservers: [{ name: "ns.example" }], last_updated: "2026-01-01", events: {}, rdap_base_urls: [] };
const data = { domains: [item], generatedAt: "2027-01-02", retrievedAt: "2027-01-02T00:00:00Z" };
const allZero = { registration: 0, renewal: "0.00", transfer: 0 };
const tld = renderTldDetail(item, data, { price: allZero });
const market = renderMarketDetail({ extension: "dot", price: allZero, provider: { name: "Porkbun", checkedAt: "2027-01-02", sourceUrl: "https://example.com" } });
for (const [page, name] of [[tld, "TLD detail"], [market, "Market detail"]]) {
  assert.equal((page.match(/Not available/g) || []).length, 3, `${name}: all zero prices should share the unavailable label`);
  assert.doesNotMatch(page, /\$0\.00/, `${name}: must not show zero as a free price`);
}
const legitimateTransferZero = renderTldDetail(item, data, { price: { registration: 10, renewal: 12, transfer: 0 } });
assert.match(legitimateTransferZero, /\$0\.00/, "transfer zero remains visible when registration and renewal are positive");
console.log("Shared zero-price rules passed for TLD and Market detail pages.");
