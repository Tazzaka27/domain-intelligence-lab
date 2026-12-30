import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [robots, vercel, marketUi, pricingApi, insightsApi, validation, codeql] = await Promise.all([
  readFile("robots.txt", "utf8"),
  readFile("vercel.json", "utf8"),
  readFile("assets/market.js", "utf8"),
  readFile("api/market-pricing.js", "utf8"),
  readFile("api/market-insights.js", "utf8"),
  readFile(".github/workflows/domainscope-validation.yml", "utf8"),
  readFile(".github/workflows/codeql.yml", "utf8")
]);

const groups = robots.split(/(?=^User-agent:)/m);
const wildcard = groups.find(group => group.startsWith("User-agent: *"));
const agents = groups.find(group => group.includes("User-agent: GPTBot"));
for (const group of [wildcard, agents]) {
  assert.ok(group, "Expected crawler policy group");
  assert.match(group, /^Allow: \/api\/market-pricing$/m);
  assert.match(group, /^Allow: \/api\/market-insights$/m);
}
assert.match(vercel, /"source": "\/market",[\s\S]*?"destination": "\/market\.html",[\s\S]*?"permanent": true/);
assert.match(vercel, /"key": "Strict-Transport-Security",[\s\S]*?"value": "max-age=31536000"/);
assert.match(vercel, /Content-Security-Policy-Report-Only/);
assert.doesNotMatch(vercel, /"key": "Content-Security-Policy",/);
assert.match(marketUi, /"Not listed"/);
assert.doesNotMatch(marketUi, /Standard TLD catalog · USD/);
for (const api of [pricingApi, insightsApi]) {
  assert.match(api, /Access-Control-Allow-Origin", "\*"/);
  assert.match(api, /Access-Control-Allow-Methods", "GET, HEAD, OPTIONS"/);
  assert.match(api, /req\.method === "OPTIONS"/);
  assert.doesNotMatch(api, /Access-Control-Allow-Credentials/);
}
const actionRefs = [...validation.matchAll(/^\s*uses:\s*([^\s#]+)(?:\s+#.*)?$/gm), ...codeql.matchAll(/^\s*uses:\s*([^\s#]+)(?:\s+#.*)?$/gm)];
assert.ok(actionRefs.length >= 4, "Expected pinned workflow actions");
for (const [, ref] of actionRefs) {
  assert.match(ref, /@[0-9a-f]{40}$/i, `Action must be pinned to a full SHA: ${ref}`);
}
assert.match(codeql, /github\/codeql-action\/init@819595899d1cfe1cc8699600736abce75d59edb3/);
assert.match(codeql, /github\/codeql-action\/analyze@819595899d1cfe1cc8699600736abce75d59edb3/);

console.log("Market discovery, CORS, HSTS, CSP staging and GitHub Actions pinning checks passed.");
