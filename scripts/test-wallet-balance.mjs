import assert from "node:assert/strict";
import { fetchEvmNativeBalance, formatUnitsExact, getEvmWalletChain } from "../lib/evm-wallet.js";
import walletBalanceHandler from "../api/wallet-balance.js";

const originalFetch = globalThis.fetch;
const rateLimitEnvNames = ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
const originalRateLimitEnv = Object.fromEntries(rateLimitEnvNames.map(name => [name, process.env[name]]));
for (const name of rateLimitEnvNames) delete process.env[name];
const address = "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3";

const makeResponse = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { "Content-Type": "application/json" }
});
const makeRes = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  setHeader(name, value) { this.headers[name] = value; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; }
});
const makeReq = (query, ip = "192.0.2.70", method = "GET") => ({
  method, query, headers: { "x-forwarded-for": ip }, socket: { remoteAddress: ip }
});

try {
  assert.equal(getEvmWalletChain("ethereum").chainId, 1);
  assert.equal(getEvmWalletChain("base").chainId, 8453);
  assert.equal(getEvmWalletChain("solana"), null);
  assert.equal(formatUnitsExact(1234500000000000000n, 18), "1.2345");
  assert.equal(formatUnitsExact(0n, 18), "0");
  assert.equal(formatUnitsExact(1n, 18), "0.000000000000000001");

  const calls = [];
  const balance = await fetchEvmNativeBalance({
    chain: "ethereum",
    address,
    fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, method: body.method, params: body.params });
      return makeResponse({
        jsonrpc: "2.0", id: body.id,
        result: body.method === "eth_chainId" ? "0x1" : "0x112210"
      });
    }
  });
  assert.equal(balance.status, "available");
  assert.equal(balance.chainId, 1);
  assert.equal(balance.rawBalance, BigInt("0x112210").toString());
  assert.equal(balance.balance, formatUnitsExact(BigInt("0x112210"), 18));
  assert.deepEqual(calls.map(item => item.method).sort(), ["eth_chainId", "eth_getBalance"]);
  assert.equal(calls.find(item => item.method === "eth_getBalance").params[0], address);

  await assert.rejects(() => fetchEvmNativeBalance({
    chain: "base", address,
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      return makeResponse({ jsonrpc: "2.0", id: body.id, result: body.method === "eth_chainId" ? "0x1" : "0x0" });
    }
  }), /rpc_chain_mismatch/);

  await assert.rejects(() => fetchEvmNativeBalance({
    chain: "ethereum", address: "not-an-address"
  }), /invalid_address/);
  await assert.rejects(() => fetchEvmNativeBalance({
    chain: "polygon", address
  }), /unsupported_chain/);

  await assert.rejects(() => fetchEvmNativeBalance({
    chain: "ethereum", address,
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      return makeResponse({ jsonrpc: "2.0", id: body.id + 1, result: "0x1" });
    }
  }), /rpc_invalid_response/);

  await assert.rejects(() => fetchEvmNativeBalance({
    chain: "ethereum", address,
    fetchImpl: async () => { throw new DOMException("timeout", "AbortError"); }
  }), /rpc_timeout/);

  const invalidChain = makeRes();
  await walletBalanceHandler(makeReq({ chain: "solana", address }, "192.0.2.71"), invalidChain);
  assert.equal(invalidChain.statusCode, 400);
  assert.equal(invalidChain.body.ok, false);

  const invalidAddress = makeRes();
  await walletBalanceHandler(makeReq({ chain: "base", address: "bad" }, "192.0.2.72"), invalidAddress);
  assert.equal(invalidAddress.statusCode, 400);

  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    return makeResponse({
      jsonrpc: "2.0", id: body.id,
      result: body.method === "eth_chainId" ? "0x2105" : "0xde0b6b3a7640000"
    });
  };
  const success = makeRes();
  await walletBalanceHandler(makeReq({ chain: "base", address }, "192.0.2.73"), success);
  assert.equal(success.statusCode, 200);
  assert.equal(success.body.data.balance, "1");
  assert.equal(success.body.data.asset, "ETH");
  assert.match(success.body.methodology, /does not return ERC-20 tokens/);

  const methodNotAllowed = makeRes();
  await walletBalanceHandler(makeReq({ chain: "ethereum", address }, "192.0.2.74", "POST"), methodNotAllowed);
  assert.equal(methodNotAllowed.statusCode, 405);

  console.log("DomainScope Wallet native balance tests passed.");
} finally {
  globalThis.fetch = originalFetch;
  for (const name of rateLimitEnvNames) {
    if (originalRateLimitEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalRateLimitEnv[name];
  }
}
