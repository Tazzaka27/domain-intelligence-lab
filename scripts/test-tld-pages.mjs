import assert from "node:assert/strict";
import { loadIanaTldRecord, loadTldPages, renderTldDetail, renderTldIndex, resetTldPagesCacheForTests } from "../lib/tld-pages.js";

const makeRecord = (name, type, manager, extra = {}) => ({
  name, status: "active", type, manager: { organization: manager },
  nameservers: [{ name: "ns1." + name + ".example", ipv4: ["192.0.2.1"], ipv6: ["2001:db8::1"] }],
  last_updated: "2026-12-01", events: { delegation: "2015-01-01" },
  rdap_base_urls: ["https://rdap.example/" + name + "/"], ds_records: [{ key_tag: 1234 }],
  ...extra
});
const fixture = {
  meta: { generated: "2026-12-30T14:49:02+00:00" },
  domains: [
    makeRecord("com", "generic", "Registry A"),
    makeRecord("id", "country-code", "PANDI"),
    makeRecord("uk", "country-code", "Nominet"),
    makeRecord("test", "special-use", "IANA"),
    makeRecord("old", "generic", "Old Registry", { status: "inactive" }),
    makeRecord("empty", "generic", "Missing NS", { nameservers: [] }),
    { name: "missing-manager", status: "active", type: "generic", manager: {}, nameservers: [{ name: "ns.example" }], last_updated: "2026-12-01" }
  ]
};

resetTldPagesCacheForTests();
const data = await loadTldPages({ fetchImpl: async () => ({ ok: true, json: async () => fixture }), now: 1000 });
assert.equal(data.domains.length, 4, "only active records with required IANA fields are indexed");
assert.deepEqual(data.domains.map(item => item.name), ["com", "id", "test", "uk"]);
assert.equal(await loadIanaTldRecord("old", { now: 2000 }), null, "inactive detail pages are excluded");
assert.equal(await loadIanaTldRecord("empty", { now: 2000 }), null, "incomplete detail pages are excluded");
assert.equal((await loadIanaTldRecord("com", { now: 2000 })).manager.organization, "Registry A");

const index = renderTldIndex(data);
assert.match(index, /Active TLD Registry Directory/);
assert.match(index, /4 active records/);
assert.match(index, /href="\/tld\/com"/);
assert.match(index, /href="\/tld\/id"/);
assert.match(index, /href="\/tld\/test"/);
assert.match(index, /href="\/tld\/uk"/);
assert.doesNotMatch(index, /href="\/tld\/old"/);
assert.match(index, /tld-directory-search/);
assert.match(index, /tld-directory-type/);
assert.match(index, /tld-directory-alpha/);
assert.match(index, /<details class="tld-directory-group" id="tld-letter-C">/);
assert.match(index, /data-open-letter="C"/);
assert.equal((index.match(/data-open-letter=/g) || []).length, 26, "all A-Z buttons are server-rendered");
assert.match(index, /<summary>/);
assert.equal((index.match(/class="tld-card" data-tld-name=/g) || []).length, data.domains.length, "all TLD links remain in server-rendered HTML");
assert.match(index, /data-tld-manager="PANDI"/);

const detail = renderTldDetail(data.domains.find(item => item.name === "id"), data, {
  price: { registration: "10.00", renewal: "12.00", transfer: "9.00" }, providerName: "Porkbun"
});
assert.match(detail, /Home/);
assert.match(detail, /TLD Directory/);
assert.match(detail, /Registry summary/);
assert.match(detail, /Country-code \(ccTLD\)/);
assert.match(detail, /PANDI/);
assert.match(detail, /Delegation date/);
assert.match(detail, /RDAP support/);
assert.match(detail, /\$10\.00/);
assert.match(detail, /href="\/market\/id"/);
assert.match(detail, /Related TLDs/);
assert.match(detail, /data-copy="ns1\.id\.example"/);
assert.match(detail, /data-copy="https:\/\/rdap\.example\/id\//);
assert.match(detail, /href="\/rdap\.html"/);
assert.match(detail, /href="\/domain-report\.html"/);

const noPriceNoRdap = renderTldDetail({ ...data.domains.find(item => item.name === "test"), rdap_base_urls: [] }, data);
assert.match(noPriceNoRdap, /No matching registrar price listed/);
assert.match(noPriceNoRdap, /Not published in this IANA record/);
assert.match(noPriceNoRdap, /Special-use/);

console.log("TLD Stage 2 tests passed: complete active IANA filtering, full server-rendered index, type/search controls, inactive/incomplete 404 eligibility, breadcrumbs, source-backed summaries, registrar prices, related TLDs, RDAP/DNS tool links, clipboard actions and missing-data handling.");
