import { loadTldPages, loadIanaTldRecord, renderTldDetail, renderTldIndex } from "../lib/tld-pages.js";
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
    if (!ext) html = renderTldIndex(data);
    else {
      if (!/^[a-z0-9-]{1,63}$/.test(ext)) return res.status(404).send("TLD not found");
      const item = await loadIanaTldRecord(ext);
      if (!item) return res.status(404).send("TLD not found");
      html = renderTldDetail(item, data);
    }
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).send(html);
  } catch {
    return res.status(503).send("IANA registry data is temporarily unavailable. Please try again later.");
  }
}
