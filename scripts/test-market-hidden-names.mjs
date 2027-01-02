import assert from "node:assert/strict";
import { isHiddenMarketName, normalizeDomaMarketActivities } from "../lib/market-insights.js";

for (const name of ["nazis.xyz", "NAZI.com", "heil-hitler.net", "usnbc.com", "usanbc.com"]) assert.equal(isHiddenMarketName(name), true, name);
for (const name of ["ashkenazi.org", "nbc.com", "synthetictokens.xyz", "nft404.com"]) assert.equal(isHiddenMarketName(name), false, name);

const now = Date.parse("2027-01-02T00:00:00Z");
const item = name => ({ name, type: "LISTED", createdAt: "2027-01-01T00:00:00Z" });
const result = normalizeDomaMarketActivities({ data: { tokenActivities: { items: [item("nazis.xyz"), item("usnbc.com"), item("nft404.com")] } } }, { now });
assert.deepEqual(result.trending.map(entry => entry.name), ["nft404.com"]);
assert.deepEqual(result.recent.map(entry => entry.name), ["nft404.com"]);
assert.equal(result.sampleSize, 1);
console.log("Market hidden-name filter tests passed.");
