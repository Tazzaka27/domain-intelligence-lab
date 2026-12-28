import assert from "node:assert/strict";
import handler from "../api/dns-lookup.js";

const originalFetch = globalThis.fetch;

function response(body) {
  return { ok: true, async json() { return body; } };
}

async function call() {
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  await handler({
    method: "GET",
    query: { domain: "example.com", types: "A,AAAA" },
    headers: { "x-forwarded-for": "198.51.100.90" },
    socket: { remoteAddress: "198.51.100.90" }
  }, res);
  return res;
}

try {
  globalThis.fetch = async url => {
    const type = new URL(url).searchParams.get("type");
    if (type === "AAAA") throw new Error("resolver unavailable");
    return response({ Status: 0, Answer: [{ name: "example.com.", type: 1, TTL: 300, data: "192.0.2.1" }] });
  };
  const result = await call();
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.records.length, 2);
  assert.equal(result.body.records.find(record => record.type === "A").resolution.state, "answer");
  assert.equal(result.body.records.find(record => record.type === "AAAA").resolution.state, "inconclusive");
  assert.deepEqual(result.body.summary.recordTypesWithTransportErrors, ["AAAA"]);
  console.log("DNS per-record transport degradation tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
