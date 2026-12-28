import assert from "node:assert/strict";
import { assessIndexedName, classifyNameMatch, rankIndexedNames } from "../lib/domain-match.js";

assert.equal(classifyNameMatch("doma.xyz", "doma.xyz"), "exact");
assert.equal(classifyNameMatch("doma.eth", "doma.xyz"), "same_label");
assert.equal(classifyNameMatch("mydoma.eth", "doma.xyz"), "contains");
assert.equal(classifyNameMatch("foo.doma.eth", "doma.xyz"), "contains");
assert.equal(classifyNameMatch("example.eth", "doma.xyz"), "unrelated");
assert.deepEqual(assessIndexedName("normal.eth"), { quality: "no_obvious_flag", qualityFlags: [] });
assert.ok(assessIndexedName("$$$eth.ny$e.eth.app.ens.domains.branland.eth").qualityFlags.includes("special_characters"));
assert.ok(assessIndexedName("foo.bar.baz.qux.eth").qualityFlags.includes("deep_name"));
const ranked = rankIndexedNames([
  { name: "mydoma.eth" },
  { name: "doma.eth" },
  { name: "doma.xyz" },
  { name: "$doma.eth" }
], "doma.xyz");
assert.deepEqual(ranked.map(item => item.name), ["doma.xyz", "doma.eth", "$doma.eth", "mydoma.eth"]);
assert.equal(ranked[1].matchType, "same_label");
assert.equal(ranked[2].quality, "review");
console.log("Domain match relevance and quality checks passed.");
