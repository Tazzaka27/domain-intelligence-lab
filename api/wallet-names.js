import { enforceRateLimit } from "../lib/guard.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const PROVIDERS = {
  goldsky: {
    baseUrl: "https://ens-api.goldsky.com",
    version: "/v2",
    coverage: ["ethereum-ens", "base-basenames"]
  },
  bigname: {
    baseUrl: "https://api.bigname.sh",
    version: "/v1",
    coverage: ["ethereum-ens"]
  }
};
const RELATIONS = new Set(["owner", "manager"]);
const PROVIDER_NAMES = new Set(["auto", "goldsky", "bigname"]);

function readSingleQuery(query, key, fallback = "") {
  if (!Object.prototype.hasOwnProperty.call(query || {}, key)) return { value: fallback };
  const value = query[key];
  if (typeof value !== "string") return { error: true };
  return { value };
}

function validPage(payload) {
  return Array.isArray(payload?.data)
    && payload.data.every(item => item && typeof item === "object" && !Array.isArray(item));
}

async function requestNames(providerName, address, relation, pageSize, cursor) {
  const provider = PROVIDERS[providerName];
  const url = new URL(provider.baseUrl + provider.version + "/addresses/" + address.toLowerCase() + "/names");
  url.searchParams.set("relation", relation);
  url.searchParams.set("page_size", String(pageSize));
  if (cursor) url.searchParams.set("cursor", cursor);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !validPage(payload)) {
      return {
        ok: false,
        sourceStatus: response.status,
        error: "The " + providerName + " indexer did not return a valid names page."
      };
    }
    return { ok: true, providerName, provider, payload };
  } catch (error) {
    return {
      ok: false,
      error: error?.name === "AbortError"
        ? "The " + providerName + " indexer timed out."
        : "The " + providerName + " indexer could not be reached."
    };
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 8, scope: "wallet-names" })) return;

  const addressParam = readSingleQuery(req.query, "address");
  const relationParam = readSingleQuery(req.query, "relation", "owner");
  const cursorParam = readSingleQuery(req.query, "cursor");
  const pageSizeParam = readSingleQuery(req.query, "page_size", "25");
  const providerParam = readSingleQuery(req.query, "provider", "auto");

  if ([addressParam, relationParam, cursorParam, pageSizeParam, providerParam].some(param => param.error)) {
    return res.status(400).json({ ok: false, error: "Each query parameter must be supplied only once." });
  }

  const address = addressParam.value.trim();
  const relation = relationParam.value.toLowerCase();
  const cursor = cursorParam.value;
  const pageSize = Number(pageSizeParam.value);
  const requestedProvider = providerParam.value.toLowerCase();

  if (!ADDRESS.test(address)) {
    return res.status(400).json({ ok: false, error: "Enter a valid 0x EVM wallet address." });
  }
  if (!RELATIONS.has(relation)) {
    return res.status(400).json({ ok: false, error: "Relation must be owner or manager." });
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    return res.status(400).json({ ok: false, error: "page_size must be an integer from 1 to 50." });
  }
  if (cursor.length > 1024) {
    return res.status(400).json({ ok: false, error: "Pagination cursor is too long." });
  }
  if (!PROVIDER_NAMES.has(requestedProvider)) {
    return res.status(400).json({ ok: false, error: "provider must be auto, goldsky or bigname." });
  }
  if (cursor && requestedProvider === "auto") {
    return res.status(400).json({ ok: false, error: "A pagination cursor must be paired with the provider that issued it." });
  }

  try {
    let result;
    let degraded = false;

    if (requestedProvider === "bigname") {
      result = await requestNames("bigname", address, relation, pageSize, cursor);
    } else {
      result = await requestNames("goldsky", address, relation, pageSize, cursor);
      if (!result.ok && requestedProvider === "auto" && !cursor) {
        result = await requestNames("bigname", address, relation, pageSize, "");
        degraded = result.ok;
      }
    }

    if (!result.ok) {
      return res.status(502).json({
        ok: false,
        status: "unavailable",
        error: result.error || "The ENS and Basenames indexers are temporarily unavailable.",
        sourceStatus: result.sourceStatus
      });
    }

    const { providerName, provider, payload } = result;
    const page = payload.page && typeof payload.page === "object" && !Array.isArray(payload.page)
      ? { ...payload.page, provider: providerName }
      : { provider: providerName };

    res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
    return res.status(200).json({
      ok: true,
      status: "indexed",
      provider: providerName,
      degraded,
      source: provider.baseUrl,
      sourceType: "indexed",
      coverage: provider.coverage,
      checkedAt: new Date().toISOString(),
      asOf: payload.meta?.as_of || null,
      address: address.toLowerCase(),
      relation,
      pageSize,
      items: payload.data,
      page,
      methodology: degraded
        ? "Goldsky was unavailable, so this response uses the public bigname ENS indexer. It covers indexed Ethereum ENS names only; Base Basenames are not included in fallback results. Owner and manager are distinct indexed relationships, not live contract proofs."
        : "Names are returned from the selected public indexer. Goldsky covers Ethereum ENS and Base Basenames; bigname fallback covers Ethereum ENS only. Results are indexer observations, not live contract proofs, and coverage or freshness may vary."
    });
  } catch {
    return res.status(502).json({
      ok: false,
      status: "unavailable",
      error: "The names indexers are temporarily unavailable."
    });
  }
}
