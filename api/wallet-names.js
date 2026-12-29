import { enforceRateLimit } from "../lib/guard.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const SOURCE = "https://ens-api.goldsky.com";
const RELATIONS = new Set(["owner", "manager"]);

function readSingleQuery(query, key, fallback = "") {
  if (!Object.prototype.hasOwnProperty.call(query || {}, key)) return { value: fallback };
  const value = query[key];
  if (typeof value !== "string") return { error: true };
  return { value };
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

  if ([addressParam, relationParam, cursorParam, pageSizeParam].some(param => param.error)) {
    return res.status(400).json({ ok: false, error: "Each query parameter must be supplied only once." });
  }

  const address = addressParam.value.trim();
  const relation = relationParam.value.toLowerCase();
  const cursor = cursorParam.value;
  const pageSize = Number(pageSizeParam.value);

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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const url = new URL(SOURCE + "/v2/addresses/" + address.toLowerCase() + "/names");
    url.searchParams.set("relation", relation);
    url.searchParams.set("page_size", String(pageSize));
    if (cursor) url.searchParams.set("cursor", cursor);

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal
    });
    const payload = await response.json().catch(() => null);
    const validItems = Array.isArray(payload?.data)
      && payload.data.every(item => item && typeof item === "object" && !Array.isArray(item));
    if (!response.ok || !validItems) {
      return res.status(502).json({
        ok: false,
        status: "unavailable",
        error: "The ENS and Basenames indexer did not return a valid names page.",
        sourceStatus: response.status
      });
    }

    const page = payload.page && typeof payload.page === "object" && !Array.isArray(payload.page)
      ? payload.page
      : null;
    res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=120");
    return res.status(200).json({
      ok: true,
      status: "indexed",
      source: SOURCE,
      sourceType: "indexed",
      checkedAt: new Date().toISOString(),
      asOf: payload.meta?.as_of || null,
      address: address.toLowerCase(),
      relation,
      pageSize,
      items: payload.data,
      page,
      methodology: "Names are returned from the Goldsky ENS Indexer API. owner represents indexed ownership; manager represents indexed control. These are separate relationships. Results are indexer observations, not a live contract proof, and indexer coverage or freshness may vary."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      status: "unavailable",
      error: error?.name === "AbortError"
        ? "The ENS and Basenames indexer timed out."
        : "The ENS and Basenames indexer is temporarily unavailable."
    });
  } finally {
    clearTimeout(timeout);
  }
}
