import { loadTldPages, loadIanaTldRecord, renderTldDetail, renderTldIndex, renderTldError } from "../lib/tld-pages.js";
import { loadMarketPricing } from "../lib/market-pricing.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");

  try {
    const data = await loadTldPages();
    const ext = typeof req.query?.ext === "string" ? req.query.ext.toLowerCase().replace(/^\./, "") : "";
    let html;
    if (!ext) {
      html = renderTldIndex(data);
    } else {
      if (!/^[a-z0-9-]{1,63}$/.test(ext)) {
        res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=60");
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return res.status(404).send(renderTldError(404, "TLD not found", "This extension is not an active, complete IANA root-zone record."));
      }
      const item = await loadIanaTldRecord(ext);
      if (!item) {
        res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=60");
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return res.status(404).send(renderTldError(404, "TLD not found", "No active IANA record with the required registry fields is available for this extension."));
      }

      let price = null;
      let providerName = "Porkbun";
      try {
        const catalog = await loadMarketPricing();
        const provider = catalog.providers.find(entry => entry.id === "porkbun");
        providerName = provider?.name || providerName;
        price = provider?.prices?.[ext] || null;
      } catch {
        price = null;
      }
      html = renderTldDetail(item, data, { price, providerName });
    }
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(html);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).send(renderTldError(503, "Registry data temporarily unavailable", "IANA could not be reached. Please try again later."));
  }
}
