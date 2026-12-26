import { enforceRateLimit } from "../lib/guard.js";
import { getNetworkPulse } from "../lib/network-pulse.js";

const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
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
  if (req.query.mode === "network-pulse") {
    if (!enforceRateLimit(req, res, { limit: 8, scope: "network-pulse" })) return;
    const pulse = await getNetworkPulse();
    res.setHeader("Cache-Control", pulse.status === "available" ? "s-maxage=60, stale-while-revalidate=300" : "s-maxage=15, stale-while-revalidate=60");
    return res.status(pulse.ok ? 200 : 502).json(pulse);
  }

  if (!enforceRateLimit(req, res, { limit: 8, scope: "domain-ecosystem" })) return;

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
    const [ensResult, baseResult, exactResult] = await Promise.all(tasks);
    const normalize = result => {
      const payload = result?.data;
      return {
        status: result?.notFound ? "not_found" : "indexed",
        items: Array.isArray(payload?.data) ? payload.data : [],
        page: payload?.page || null,
        asOf: payload?.meta?.as_of || null,
        sourceStatus: result?.status || null
      };
    };
    const ens = normalize(ensResult);
    const base = normalize(baseResult);
    const exact = exactResult ? {
      status: exactResult.notFound ? "not_found" : "indexed",
      data: exactResult.data?.data || null,
      asOf: exactResult.data?.meta?.as_of || null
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
