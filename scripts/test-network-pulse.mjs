import assert from "node:assert/strict";
import domainEcosystemHandler from "../api/domain-ecosystem.js";

const originalFetch = globalThis.fetch;
const nowSeconds = Math.floor(Date.now() / 1000);
const makeResponse = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { "Content-Type": "application/json" }
});
const makeRes = () => ({
  statusCode: 200,
  headers: {},
  body: undefined,
  setHeader(name, value) { this.headers[name] = value; return this; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
});
const makeReq = (ip, method = "GET") => ({
  method,
  query: { mode: "network-pulse" },
  headers: { "x-forwarded-for": ip },
  socket: { remoteAddress: ip }
});
const rpcResult = (method, chainId) => {
  if (method === "eth_chainId") return chainId;
  if (method === "eth_blockNumber") return "0x1234";
  if (method === "eth_gasPrice") return "0x3b9aca00";
  if (method === "eth_getBlockByNumber") return { timestamp: "0x" + nowSeconds.toString(16) };
  throw new Error("Unexpected RPC method: " + method);
};

try {
  const methods = [];
  globalThis.fetch = async (url, options = {}) => {
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    const body = JSON.parse(options.body);
    methods.push(network + ":" + body.method);
    return makeResponse({ jsonrpc: "2.0", id: body.id, result: rpcResult(body.method, network === "base" ? "0x2105" : "0x1") });
  };
  const success = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.201"), success);
  assert.equal(success.statusCode, 200);
  assert.equal(success.body.ok, true);
  assert.equal(success.body.status, "operational");
  assert.equal(success.body.summary.networksOnline, 2);
  assert.deepEqual(success.body.networks.map(item => item.chainId), [1, 8453]);
  assert.ok(success.body.networks.every(item => item.status === "online"));
  assert.ok(methods.includes("ethereum:eth_chainId") && methods.includes("base:eth_chainId"), "Both RPC endpoints must prove their chain identity.");
  assert.equal(success.headers["Cache-Control"], "s-maxage=15, stale-while-revalidate=15");

  let wrongChainCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    wrongChainCalls += 1;
    const body = JSON.parse(options.body);
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    const chainId = body.method === "eth_chainId" ? (network === "base" ? "0x1" : "0x1") : rpcResult(body.method, network === "base" ? "0x2105" : "0x1");
    return makeResponse({ jsonrpc: "2.0", id: body.id, result: chainId });
  };
  const mismatch = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.202"), mismatch);
  assert.equal(mismatch.statusCode, 200);
  assert.equal(mismatch.body.status, "degraded");
  assert.equal(mismatch.body.networks.find(item => item.id === "base").status, "unavailable");
  assert.ok(wrongChainCalls >= 2);

  globalThis.fetch = async (url, options = {}) => {
    const body = JSON.parse(options.body);
    if (String(url).includes("base-rpc") && body.method === "eth_blockNumber") {
      return new Response("upstream unavailable", { status: 503 });
    }
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    return makeResponse({ jsonrpc: "2.0", id: body.id, result: rpcResult(body.method, network === "base" ? "0x2105" : "0x1") });
  };
  const partial = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.203"), partial);
  assert.equal(partial.body.status, "degraded");
  assert.equal(partial.body.networks.find(item => item.id === "ethereum").status, "online");
  assert.equal(partial.body.networks.find(item => item.id === "base").status, "unavailable");

  globalThis.fetch = async (url, options = {}) => {
    const body = JSON.parse(options.body);
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    const result = rpcResult(body.method, network === "base" ? "0x2105" : "0x1");
    return makeResponse({ jsonrpc: "2.0", id: body.id + (network === "base" ? 1 : 0), result });
  };
  const invalidEnvelope = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.205"), invalidEnvelope);
  assert.equal(invalidEnvelope.body.status, "degraded");
  assert.equal(invalidEnvelope.body.networks.find(item => item.id === "base").status, "unavailable");

  globalThis.fetch = async (url, options = {}) => {
    const body = JSON.parse(options.body);
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    let result = rpcResult(body.method, network === "base" ? "0x2105" : "0x1");
    if (network === "ethereum" && body.method === "eth_blockNumber") result = "0x12zz";
    return makeResponse({ jsonrpc: "2.0", id: body.id, result });
  };
  const invalidHex = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.206"), invalidHex);
  assert.equal(invalidHex.body.status, "degraded");
  assert.equal(invalidHex.body.networks.find(item => item.id === "ethereum").status, "unavailable");

  globalThis.fetch = async (url, options = {}) => {
    const body = JSON.parse(options.body);
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    let result = rpcResult(body.method, network === "base" ? "0x2105" : "0x1");
    if (network === "base" && body.method === "eth_getBlockByNumber") {
      result = { timestamp: "0x" + (nowSeconds + 500).toString(16) };
    }
    return makeResponse({ jsonrpc: "2.0", id: body.id, result });
  };
  const futureTimestamp = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.207"), futureTimestamp);
  assert.equal(futureTimestamp.body.status, "degraded");
  assert.equal(futureTimestamp.body.networks.find(item => item.id === "base").status, "unavailable");

  globalThis.fetch = async (url, options = {}) => {
    const body = JSON.parse(options.body);
    const network = String(url).includes("base-rpc") ? "base" : "ethereum";
    if (network === "base" && body.method === "eth_blockNumber") {
      throw new DOMException("Simulated RPC timeout", "AbortError");
    }
    return makeResponse({
      jsonrpc: "2.0",
      id: body.id,
      result: rpcResult(body.method, network === "base" ? "0x2105" : "0x1")
    });
  };
  const timedOut = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.208"), timedOut);
  assert.equal(timedOut.body.status, "degraded");
  assert.equal(timedOut.body.networks.find(item => item.id === "base").status, "unavailable");
  assert.equal(timedOut.body.networks.find(item => item.id === "base").error, "RPC request timed out.");

  const methodNotAllowed = makeRes();
  await domainEcosystemHandler(makeReq("192.0.2.204", "POST"), methodNotAllowed);
  assert.equal(methodNotAllowed.statusCode, 405);
  assert.equal(methodNotAllowed.body.ok, false);

  console.log("DomainScope Network Pulse tests passed.");
} finally {
  globalThis.fetch = originalFetch;
}
