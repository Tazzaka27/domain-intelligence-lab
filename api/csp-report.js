import { enforceRateLimit } from "../lib/guard.js";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_REPORTS = 10;

function originOnly(value) {
  if (typeof value !== "string" || !value) return null;
  try { return new URL(value).origin; }
  catch { return value.slice(0, 120); }
}

async function readRawBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += value.length;
    if (total > MAX_BODY_BYTES) throw new Error("CSP report payload too large.");
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function normalizeReport(input) {
  const report = input?.["csp-report"] || input?.body || input;
  if (!report || typeof report !== "object" || Array.isArray(report)) return null;
  const directive = report.effectiveDirective || report["violated-directive"] || report.directive;
  if (typeof directive !== "string" || directive.length > 120) return null;
  return {
    directive,
    blockedOrigin: originOnly(report.blockedURL || report["blocked-uri"] || report.blockedUri),
    documentOrigin: originOnly(report.documentURL || report["document-uri"] || report.documentUri),
    disposition: typeof report.disposition === "string" ? report.disposition.slice(0, 32) : "report"
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  const length = Number(req.headers?.["content-length"] || 0);
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) return res.status(413).json({ ok: false, error: "Report payload too large." });
  if (!await enforceRateLimit(req, res, { limit: 30, windowMs: 60_000, scope: "csp-report" })) return;

  let payload = req.body;
  if (payload === undefined || payload === null) {
    try { payload = await readRawBody(req); }
    catch { return res.status(413).json({ ok: false, error: "Report payload too large." }); }
  }
  if (typeof payload === "string") {
    if (Buffer.byteLength(payload, "utf8") > MAX_BODY_BYTES) return res.status(413).json({ ok: false, error: "Report payload too large." });
    try { payload = JSON.parse(payload); } catch { return res.status(400).json({ ok: false, error: "Invalid report JSON." }); }
  }
  const reports = Array.isArray(payload) ? payload.slice(0, MAX_REPORTS) : [payload];
  const normalized = reports.map(normalizeReport).filter(Boolean);
  if (!normalized.length) return res.status(400).json({ ok: false, error: "No valid CSP report found." });

  // Log only directive and origins; never retain full URLs, query strings, or raw report bodies.
  for (const report of normalized) console.info("[CSP report-only]", JSON.stringify(report));
  res.setHeader("Cache-Control", "no-store");
  return res.status(204).end();
}
