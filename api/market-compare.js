import { enforceRateLimit } from "../lib/guard.js";
import { compareDomainAcrossRegistrars } from "../lib/market-compare.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!await enforceRateLimit(req, res, { limit: 20, scope: "market-compare" })) return;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=120");
  try {
    const domain = typeof req.query?.domain === "string" ? req.query.domain : "";
    const comparison = await compareDomainAcrossRegistrars(domain, {
      forceRefresh: req.query?.refresh === "1"
    });
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).json(comparison);
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    const invalid = error?.code === "INVALID_DOMAIN";
    return res.status(invalid ? 400 : 503).json({
      ok: false,
      errorCode: error?.code || "MARKET_COMPARE_UNAVAILABLE",
      error: invalid ? "Enter a valid full domain name." : "Registrar comparison is temporarily unavailable."
    });
  }
}
