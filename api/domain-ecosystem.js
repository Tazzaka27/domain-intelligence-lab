import { enforceRateLimit } from "../lib/guard.js";
import { rankIndexedNames } from "../lib/domain-match.js";

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
const SOURCE = "https://ens-api.goldsky.com";

async function readJson(url, signal) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 404) return { notFound: true, data: null, status: 404 };
  if (!response.ok || !payload) throw new Error("upstream");
  return { notFound: false, data: payload, status: response.status };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 8, scope: "domain-ecosystem" })) return;

  if (req.query.mode === "network-pulse") {
    res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=15");
    if (!await enforceRateLimit(req, res, { limit: 12, scope: "network-pulse" })) return;
    const checkedAt = new Date().toISOString();
    const networks = [
      { id: "ethereum", name: "Ethereum", chainId: 1, rpc: "https://ethereum-rpc.publicnode.com" },
      { id: "base", name: "Base", chainId: 8453, rpc: "https://base-rpc.publicnode.com" }
    ];
    const inspect = async network => {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6500);
      let requestId = 0;
      const rpc = async (method, params = []) => {
        const id = ++requestId;
        const response = await fetch(network.rpc, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
          signal: controller.signal
        });
        if (!response.ok) throw new Error("RPC HTTP " + response.status);
        const payload = await response.json();
        if (!payload || typeof payload !== "object" || payload.jsonrpc !== "2.0" || payload.id !== id) {
          throw new Error("RPC returned an invalid response envelope");
        }
        if (payload.error || !Object.prototype.hasOwnProperty.call(payload, "result") || payload.result == null) {
          throw new Error("RPC returned no result");
        }
        return payload.result;
      };
      try {
        const [chainIdHex, heightHex, gasHex, block] = await Promise.all([
          rpc("eth_chainId"),
          rpc("eth_blockNumber"),
          rpc("eth_gasPrice"),
          rpc("eth_getBlockByNumber", ["latest", false])
        ]);
        const isHexQuantity = value => typeof value === "string" && /^0x[0-9a-f]+$/i.test(value);
        if (!isHexQuantity(chainIdHex) || BigInt(chainIdHex) !== BigInt(network.chainId)) {
          throw new Error("RPC chain ID mismatch");
        }
        if (!isHexQuantity(heightHex) || !isHexQuantity(gasHex) ||
            !block || typeof block !== "object" || Array.isArray(block) ||
            !isHexQuantity(block.timestamp)) {
          throw new Error("RPC returned invalid block metadata");
        }
        const latencyMs = Date.now() - startedAt;
        const blockNumberBigInt = BigInt(heightHex);
        const blockTimestampBigInt = BigInt(block.timestamp);
        if (blockNumberBigInt > BigInt(Number.MAX_SAFE_INTEGER) ||
            blockTimestampBigInt > BigInt(Number.MAX_SAFE_INTEGER) ||
            blockTimestampBigInt <= 0n) {
          throw new Error("RPC returned unsafe block metadata");
        }
        const blockNumber = Number(blockNumberBigInt);
        const blockTimestamp = Number(blockTimestampBigInt);
        const nowSeconds = Math.floor(Date.now() / 1000);
        if (blockTimestamp > nowSeconds + 120) {
          throw new Error("RPC returned a future block timestamp");
        }
        const blockAgeSeconds = Math.max(0, nowSeconds - blockTimestamp);
        const gasGwei = Number(BigInt(gasHex)) / 1e9;
        return {
          id: network.id, name: network.name, chainId: network.chainId,
          status: "online", blockNumber,
          blockTimestamp: new Date(blockTimestamp * 1000).toISOString(),
          blockAgeSeconds, gasPriceGwei: Number.isFinite(gasGwei) ? gasGwei : null,
          latencyMs, source: network.rpc
        };
      } catch (error) {
        controller.abort();
        return {
          id: network.id, name: network.name, chainId: network.chainId,
          status: "unavailable", latencyMs: Date.now() - startedAt,
          source: network.rpc,
          error: error?.name === "AbortError" ? "RPC request timed out." : "Public RPC temporarily unavailable."
        };
      } finally {
        clearTimeout(timeout);
      }
    };
    const results = await Promise.all(networks.map(inspect));
    const online = results.filter(item => item.status === "online").length;
    return res.status(200).json({
      ok: true, checkedAt, sourceType: "public-rpc",
      status: online === results.length ? "operational" : online ? "degraded" : "unavailable",
      summary: { networksChecked: results.length, networksOnline: online },
      networks: results,
      methodology: "Point-in-time observations from public JSON-RPC endpoints. Latency is measured from this API instance and can vary by region. Block age is not a finality guarantee; gas price is the RPC-reported execution gas price and may not represent total transaction fees."
    });
  }

  const name = typeof req.query.name === "string" ? req.query.name.trim().toLowerCase().replace(/\.$/, "") : "";
  if (!HOSTNAME.test(name) || name.startsWith("-") || name.includes("..")) {
    return res.status(400).json({ ok: false, error: "Enter a valid public domain or ENS/Basename name." });
  }

  const label = name.split(".")[0];
  const exactNamespace = name.endsWith(".base.eth") ? "basenames" : name.endsWith(".eth") ? "ens" : null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const search = namespace => {
      const url = new URL(SOURCE + "/v2/search");
      url.searchParams.set("q", label);
      url.searchParams.set("namespace", namespace);
      url.searchParams.set("match", "contains");
      url.searchParams.set("page_size", "5");
      return readJson(url, controller.signal);
    };
    const tasks = [
      search("ens"),
      search("basenames"),
      exactNamespace ? readJson(SOURCE + "/v2/names/" + encodeURIComponent(name), controller.signal) : Promise.resolve(null)
    ];
    const settled = await Promise.allSettled(tasks);
    const ensResult = settled[0].status === "fulfilled" ? settled[0].value : null;
    const baseResult = settled[1].status === "fulfilled" ? settled[1].value : null;
    const exactResult = settled[2].status === "fulfilled" ? settled[2].value : null;
    const normalize = result => {
      const payload = result?.data;
      return {
        status: !result ? "unavailable" : result.notFound ? "not_found" : "indexed",
        items: rankIndexedNames(Array.isArray(payload?.data) ? payload.data : [], name),
        page: payload?.page || null,
        asOf: payload?.meta?.as_of || null,
        sourceStatus: result?.status || null
      };
    };
    const ens = normalize(ensResult);
    const base = normalize(baseResult);
    const exact = exactNamespace ? {
      status: !exactResult ? "unavailable" : exactResult.notFound ? "not_found" : "indexed",
      data: exactResult?.data?.data || null,
      asOf: exactResult?.data?.meta?.as_of || null
    } : null;

    return res.status(200).json({
      ok: true,
      source: SOURCE,
      sourceType: "indexed",
      checkedAt: new Date().toISOString(),
      query: name,
      searchTerm: label,
      exactNamespace,
      ethereum: { chainId: 1, network: "ethereum", namespace: "ens", ...ens },
      base: { chainId: 8453, network: "base", namespace: "basenames", ...base },
      exact,
      partial: settled.some(result => result.status === "rejected"),
      methodology: "Indexed ENS v1/v2 and Base Basenames observations from Goldsky ENS Indexer API. Results are indexed data, not live RPC verification. The index may not include arbitrary custom resolvers or offchain CCIP-Read names. Search matches are related names, not proof of common ownership."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: error?.name === "AbortError"
        ? "ENS and Basenames indexer timed out."
        : "ENS and Basenames indexer is temporarily unavailable."
    });
  } finally {
    clearTimeout(timeout);
  }
}
