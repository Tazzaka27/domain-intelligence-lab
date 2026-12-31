import { enforceRateLimit } from "../lib/guard.js";
import { loadDomaMarketInsights } from "../lib/market-insights.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Accept, Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 20, scope: "market-insights" })) return;
  if (req.query?.refresh === "1" && !await enforceRateLimit(req, res, { limit: 1, windowMs: 60_000, scope: "market-insights-refresh" })) return;

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
  try {
    const insights = await loadDomaMarketInsights({
      forceRefresh: req.query?.refresh === "1"
    });
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).json(insights);
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({
      ok: false,
      source: "Doma Multi-Chain Subgraph",
      checkedAt: new Date().toISOString(),
      errorCode: error?.name === "AbortError" ? "DOMA_TIMEOUT" : (error?.code || "DOMA_NETWORK_ERROR"),
      upstreamStatus: Number.isInteger(error?.upstreamStatus) ? error.upstreamStatus : undefined,
      error: error?.name === "AbortError"
        ? "Doma market activity timed out. Try again later."
        : "Doma market activity is temporarily unavailable. No trend data is being estimated."
    });
  }
}
