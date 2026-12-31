import { loadMarketPricing } from "../lib/market-pricing.js";
import { loadIanaTldRecord } from "../lib/tld-pages.js";
import { renderMarketDetail, renderMarketIndex, renderMarketError } from "../lib/market-pages.js";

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
  if (extension && !EXTENSION_PATTERN.test(extension)) { res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=60"); return res.status(404).send(renderMarketError(404, "Extension not found", "This extension is not in the published Porkbun price catalog.")); }

  try {
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
    const catalog = await loadMarketPricing();
    if (!extension) { const index = renderMarketIndex(catalog); if (req.method === "HEAD") return res.status(200).end(); return res.status(200).send(index); }
    const provider = catalog.providers.find(item => item.id === "porkbun");
    const price = provider?.prices?.[extension];
    if (!provider || !price) { res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=60"); return res.status(404).send(renderMarketError(404, "No price published", "Porkbun does not publish a usable standard price for this extension.")); }

    let ianaRecord = null;
    try {
      ianaRecord = await loadIanaTldRecord(extension);
    } catch {
      ianaRecord = null;
    }

    const html = renderMarketDetail({ extension, price, provider, ianaRecord, extensions: Object.keys(provider.prices || {}) });
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(html);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).send(renderMarketError(503, "Prices temporarily unavailable", "The source could not be reached. No prices have been estimated."));
  }
}
