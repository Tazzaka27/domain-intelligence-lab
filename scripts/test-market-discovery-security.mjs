import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pricingHandler from "../api/market-pricing.js";
import insightsHandler from "../api/market-insights.js";

const [robots, vercel, marketUi, pricingApi, insightsApi, validation, codeql] = await Promise.all([
  readFile("robots.txt", "utf8"),
  readFile("vercel.json", "utf8"),
  readFile("assets/market.js", "utf8"),
  readFile("api/market-pricing.js", "utf8"),
  readFile("api/market-insights.js", "utf8"),
  readFile(".github/workflows/domainscope-validation.yml", "utf8"),
  readFile(".github/workflows/codeql.yml", "utf8")
]);

const groups = [];
let currentAgents = [];
let currentRules = [];
for (const line of robots.split(/\r?\n/)) {
  if (line.startsWith("User-agent:")) {
    if (currentRules.length) {
      groups.push({ agents: currentAgents, rules: currentRules });
      currentAgents = [];
      currentRules = [];
    }
    currentAgents.push(line.slice("User-agent:".length).trim());
    continue;
  }
  if (line.trim() && !line.trim().startsWith("#")) currentRules.push(line.trim());
}
if (currentRules.length) groups.push({ agents: currentAgents, rules: currentRules });
const crawlerGroups = [
  groups.find(group => group.agents.includes("*")),
  groups.find(group => group.agents.includes("GPTBot") && group.agents.includes("Perplexity-User"))
];
for (const group of crawlerGroups) {
  assert.ok(group, "Expected crawler policy group");
  assert.ok(group.rules.includes("Allow: /api/market-pricing"));
  assert.ok(group.rules.includes("Allow: /api/market-insights"));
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


function createResponseRecorder() {
  return {
    headers: {},
    statusCode: 200,
    ended: false,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    end() { this.ended = true; return this; },
    json(body) { this.body = body; return this; }
  };
}

for (const handler of [pricingHandler, insightsHandler]) {
  const response = createResponseRecorder();
  await handler({ method: "OPTIONS", headers: {}, query: {} }, response);
  assert.equal(response.statusCode, 204, "CORS preflight must return 204");
  assert.equal(response.ended, true, "CORS preflight must end the response");
  assert.equal(response.headers["access-control-allow-origin"], "*");
  assert.equal(response.headers["access-control-allow-methods"], "GET, HEAD, OPTIONS");
  assert.equal(response.headers["access-control-allow-headers"], "Accept, Content-Type");
  assert.equal(response.headers["access-control-allow-credentials"], undefined);
}

console.log("Market discovery, CORS, HSTS, CSP staging and GitHub Actions pinning checks passed.");
