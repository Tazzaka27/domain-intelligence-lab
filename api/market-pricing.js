import { loadMarketPricing } from "../lib/market-pricing.js";
import { enforceRateLimit } from "../lib/guard.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Accept, Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 30, scope: "market-pricing" })) return;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
  try {
    const catalog = await loadMarketPricing();
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).json(catalog);
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({
      ok: false,
      errorCode: error?.code || "REGISTRAR_PRICING_UNAVAILABLE",
      upstreamStatus: Number.isInteger(error?.upstreamStatus) ? error.upstreamStatus : undefined,
      error: "Registrar pricing is temporarily unavailable. No prices have been estimated."
    });
  }
}
