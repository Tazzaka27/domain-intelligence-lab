import assert from "node:assert/strict";
import fs from "node:fs";

const read = path => fs.readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("domain-report.html");
const client = read("assets/domain-report.js");
const home = read("index.html");
const tools = read("domain-tools.html");

assert.equal((html.match(/id="domain-report-form"/g) || []).length, 1, "Domain Report must keep one search form");
for (const id of ["rdap-value", "dns-records", "tls-value", "tld-value", "market-value"]) {
  assert.ok(html.includes('id="' + id + '"'), "Missing result area: " + id);
}
for (const endpoint of [
  "/api/rdap-lookup", "/api/dns-lookup", "/api/domain-https", "/api/tls-inspect",
  "/api/market-pricing", "/api/doma-names", "/api/domain-ecosystem"
]) assert.ok(client.includes(endpoint), "Missing independent source: " + endpoint);

assert.ok(client.includes("Promise.allSettled"), "Source requests must fail independently");
assert.ok(client.includes("passportCopyResetTimer = window.setTimeout"), "Copy confirmation must reset automatically");
assert.ok(client.includes("textContent = \"Copied\""), "Copy confirmation label must remain explicit");
assert.ok(client.includes("}, 2000);"), "Copy confirmation must reset after approximately two seconds");
assert.ok(client.includes("resetPassportCopyLabel();"), "A new report must restore the original copy label");
assert.ok(client.includes('getJson("/api/rdap-lookup", { domain }, signal)'), "RDAP must use the existing IANA-backed route");
assert.ok(client.includes('getJson("/api/tls-inspect", { domain }, signal)'), "TLS must use the existing TLS route");
assert.ok(client.includes("results.rdap.found === false") || client.includes("data.found === false"), "RDAP no-match must remain distinct");
assert.ok(client.includes("does not establish availability") || client.includes("does not guarantee registration availability"), "RDAP must not claim availability");
assert.ok(client.includes('href="/market/'), "Market detail link must be rendered");
assert.ok(client.includes('href="/tld/'), "IANA detail link must be rendered");
assert.match(client, /\.sort\(\(a, b\) => b\.length - a\.length\)\[0\] \|\| null/, "Market extension must use the longest exact suffix and never fall back to a shorter TLD price");
assert.match(client, /results\.marketExtension \? provider\.prices\?\.\[results\.marketExtension\] : null/, "Market source status must require an actual full-suffix price match");
assert.match(client, /answer\.type === 15/, "MX records must only count DNS type 15 answers");
assert.match(client, /Null MX — this domain does not accept email/, "Null MX must be distinguished from active MX");
assert.match(client, /Cannot determine \(/, "SERVFAIL and other resolver failures must be rendered as inconclusive");
assert.match(client, /httpsReachable === true/, "HTTPS success must require confirmed reachability");
assert.match(client, /tlsAvailable === true/, "TLS success must require available TLS evidence");
assert.match(client, /usable evidence/, "Summary must count usable evidence rather than fulfilled requests");
assert.match(client, /Report generated with no usable source observations\. All sources are unavailable or inconclusive/, "Total source outage must not be reported as a normal report");
assert.match(client, /previous report has been cleared/i, "Invalid input and unexpected failures must clear previous report state");
assert.match(client, /record\.resolution\?\.reason === "cname_alias"/, "CNAME aliases must not be shown as duplicate AAAA records");
assert.match(client, /key === "https" \? \(data\.httpsReachable === true \? "success" : "inconclusive"\)/, "HTTPS source state must distinguish reachable from unconfirmed");
assert.match(client, /key === "market" \? \(data\.providers\?\.some/, "Market source state must require an actual price for the queried extension");

const initial = client.slice(client.indexOf('const initialDomain ='), client.indexOf("passportCopyButton.addEventListener"));
assert.ok(initial.includes('$("report-domain").value'), "Query parameter may prefill the input");
assert.ok(!initial.includes("generate("), "Query parameter must never trigger an automatic lookup");
assert.ok(home.includes('href="/domain-report.html">Open Cek Domain'), "Home page must link to Cek Domain");
assert.ok(tools.includes("<h3>Cek Domain</h3>"), "Domain Tools must link to Cek Domain");
assert.ok(html.includes("@media(max-width:600px){.report-grid,.ecosystem-grid{grid-template-columns:1fr}"), "Results must collapse to one column on mobile");

console.log("Domain Report wiring checks passed.");

