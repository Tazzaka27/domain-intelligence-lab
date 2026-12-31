import { loadMarketPricing } from "../lib/market-pricing.js";
import { renderMarketSitemap } from "../lib/market-pages.js";
import { enforceRateLimit } from "../lib/guard.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }
  if (!await enforceRateLimit(req, res, { limit: 10, scope: "market-sitemap" })) return;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
  try {
    const catalog = await loadMarketPricing();
    const xml = renderMarketSitemap(catalog);
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(xml);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).send("Market sitemap is temporarily unavailable.");
  }
}
