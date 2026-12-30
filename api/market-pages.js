import { loadMarketPricing } from "../lib/market-pricing.js";
import { loadIanaTldRecord } from "../lib/tld-pages.js";
import { renderMarketDetail } from "../lib/market-pages.js";

const EXTENSION_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/;

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");

  const extension = typeof req.query?.ext === "string"
    ? req.query.ext.toLowerCase().replace(/^\.+/, "")
    : "";
  if (!EXTENSION_PATTERN.test(extension)) return res.status(404).send("Extension not found");

  try {
    const catalog = await loadMarketPricing();
    const provider = catalog.providers.find(item => item.id === "porkbun");
    const price = provider?.prices?.[extension];
    if (!provider || !price) return res.status(404).send("No registrar price is published for this extension.");

    let ianaRecord = null;
    try {
      ianaRecord = await loadIanaTldRecord(extension);
    } catch {
      ianaRecord = null;
    }

    const html = renderMarketDetail({ extension, price, provider, ianaRecord });
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(html);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).send("Registrar pricing is temporarily unavailable. No prices have been estimated.");
  }
}
