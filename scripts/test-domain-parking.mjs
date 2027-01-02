import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../assets/domain-parking.js", import.meta.url), "utf8");
const context = { window: {} };
vm.runInNewContext(source, context);
const api = context.window.DomainScopeParking;

const match = api.compareNameservers(["NS1.EXAMPLE.NET.", "ns2.example.net"], ["ns2.example.net.", "ns1.example.net"]);
assert.equal(match.state, "match", "Case and trailing dots must not create false mismatches.");
const mismatch = api.compareNameservers(["ns1.example.net", "ns2.example.net"], ["ns1.other.net", "ns2.other.net"]);
assert.equal(mismatch.state, "mismatch");
assert.deepEqual(Array.from(mismatch.dnsOnly), ["ns1.example.net", "ns2.example.net"]);
assert.deepEqual(Array.from(mismatch.rdapOnly), ["ns1.other.net", "ns2.other.net"]);
assert.equal(api.compareNameservers([], ["ns1.example.net"]).state, "unavailable");

const signals = api.detectParkingSignals(
  ["ns1.parkingcrew.net.", "ns2.sedoparking.com", "ns1.example.net"],
  ["landing.bodis.com."]
);
assert.equal(signals.length, 3);
assert.ok(signals.some(item => item.provider === "ParkingCrew" && item.source === "NS"));
assert.ok(signals.some(item => item.provider === "Sedo" && item.source === "NS"));
assert.ok(signals.some(item => item.provider === "Bodis" && item.source === "CNAME"));
assert.equal(api.detectParkingSignals(["ns1.example.net"], ["parkingcrew.net.attacker.example"]).length, 0,
  "Substring lookalikes and nested suffixes must not create false parking flags.");

const report = await readFile(new URL("../assets/domain-report.js", import.meta.url), "utf8");
assert.match(report, /renderDomainSignals\(results\.dns, results\.rdap\)/);
assert.match(report, /domainSignals:/);
assert.match(report, /nameserverComparison/);
assert.match(report, /parkingIndicators/);
console.log("Domain parking and RDAP/DNS nameserver consistency tests passed.");