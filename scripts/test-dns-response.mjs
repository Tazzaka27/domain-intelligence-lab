import assert from "node:assert/strict";
import { interpretDnsResponse } from "../lib/dns-response.js";

assert.equal(interpretDnsResponse(0, [{ data: "192.0.2.1" }]).state, "answer");
assert.equal(interpretDnsResponse(0, []).state, "nodata");
assert.equal(interpretDnsResponse(3, []).state, "nxdomain");
assert.equal(interpretDnsResponse(2, []).state, "servfail");
assert.equal(interpretDnsResponse(5, []).state, "refused");
assert.equal(interpretDnsResponse(null, []).state, "inconclusive");
assert.equal(interpretDnsResponse(3, []).rcodeName, "NXDOMAIN");
assert.equal(interpretDnsResponse(2, []).hasAnswers, false);
console.log("DNS response RCODE interpretation tests passed.");
