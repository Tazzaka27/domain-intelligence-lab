import domaNamesHandler from "./doma-names.js";
import tldRegistryHandler from "./tld-registry.js";

const SITE = "https://www.domainscopelab.xyz";

// The CDN keys on the full URL, so "?anything" bypasses it. Keep the last good
// Doma page in memory so those requests do not each reach the upstream source.
const DOMA_PAGE_TTL_MS = 5 * 60 * 1000;
let domaPage = null;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function formatDate(value) {
  if (!value) return "Not supplied by source";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().replace("T", " ").replace(/\.000Z$/, " UTC").replace("Z", " UTC");
}

function callJsonHandler(handler, req, query) {
  return new Promise(async (resolve) => {
    const response = {
      statusCode: 200,
      body: null,
      headers: {},
      setHeader(name, value) { this.headers[name] = value; return this; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; resolve({ statusCode: this.statusCode, body, headers: this.headers }); return this; }
    };
    try {
      await handler({ method: "GET", query, headers: req.headers, socket: req.socket }, response);
      if (response.body === null) resolve({ statusCode: response.statusCode, body: null, headers: response.headers });
    } catch {
      resolve({ statusCode: 502, body: { ok: false, error: "The upstream data source is temporarily unavailable." }, headers: response.headers });
    }
  });
}

function layout(title, description, content, canonical) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${escapeHtml(description)}">
<meta name="theme-color" content="#07111b">
<title>${escapeHtml(title)} — DomainScope</title>
<link rel="canonical" href="${SITE}/${canonical}">
<link rel="icon" type="image/png" href="/assets/domainscope-logo.png">
<link rel="stylesheet" href="/assets/styles.css">
<link rel="stylesheet" href="/assets/design-system.css">
<script defer src="/assets/analytics.js"></script>
<script defer src="/assets/site-shell.js"></script>
<style>
.agent-content{max-width:1100px;margin:44px auto;padding:0 22px 64px;color:#e8f0f6}
.agent-content h1{font-size:clamp(32px,5vw,48px);line-height:1.12;margin:8px 0 14px}
.agent-content h2{font-size:21px;margin:28px 0 10px}
.agent-content p,.agent-content li{color:#b7c7d3;line-height:1.75}
.agent-content a{color:#5bd6c5}
.agent-content .eyebrow{color:#5bd6c5;font:11px monospace;letter-spacing:1.8px}
.agent-content .panel{margin:18px 0;padding:20px;border:1px solid #203647;border-radius:13px;background:#0d1c29}
.agent-content .meta{color:#91a6b7;font:12px monospace;overflow-wrap:anywhere}
.agent-content .table-scroll{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain}
.agent-content table{width:100%;min-width:640px;border-collapse:collapse;margin:16px 0;font-size:13px}
.agent-content th,.agent-content td{text-align:left;padding:11px;border-bottom:1px solid #203647;vertical-align:top}
.agent-content th{color:#5bd6c5;font:11px monospace;letter-spacing:1px}
.agent-content code{color:#b8e4df;overflow-wrap:anywhere}
.agent-content .notice{border-left:3px solid #79b8ff;padding:8px 14px;background:#0d1c29}
@media(max-width:650px){.agent-content{margin:28px auto;padding:0 16px 48px}.agent-content .panel{padding:16px}.agent-content table{font-size:12px}.agent-content th,.agent-content td{padding:8px}}
</style>
</head>
<body>
<header class="site-header">
<a class="brand" href="/" aria-label="DomainScope home"><img class="brand-logo" src="/assets/domainscope-logo.png" alt="DomainScope"><span>DomainScope<span class="brand-dot">.</span></span></a>
<nav class=\"main-nav\" aria-label=\"Main navigation\">\n<a href=\"/market.html\">Market</a><a href=\"/domain-tools.html\">Domain Tools</a><a href=\"/doma.html\">Wallet Explorer</a><a href=\"/agent-hub.html\">Agents</a>\n</nav>
</header>
<main class="agent-content">${content}</main>
<footer class="site-footer"><a class="brand" href="/"><img class="brand-logo" src="/assets/domainscope-logo.png" alt="DomainScope"><span>DomainScope<span class="brand-dot">.</span></span></a><p>© DomainScope. Independent domain intelligence.</p><nav class=\"ds-footer-links\" aria-label=\"Footer\"><a href=\"/domain-report.html\">Domain Report</a><a href=\"/rdap.html\">RDAP Lookup</a><a href=\"/tlds.html\">TLD Explorer</a><a href=\"/network-pulse.html\">Network Pulse</a><a href=\"/knowledge.html\">Knowledge</a><a href=\"/docs.html\">Docs</a><a href=\"/about.html\">About</a><a href=\"/streak.html\">Research streak</a><a href=\"/privacy.html\">Privacy</a><a href=\"/security.html\">Security</a></nav></footer>
</body>
</html>`;
}

function domainGuide() {
  const content = `<p class="eyebrow">AGENT-READY RESEARCH GUIDE / HISTORICAL SOURCE SNAPSHOT</p>
<h1>How to inspect a domain</h1>
<p>DomainScope combines DNS, RDAP registration and TLS observations. The example below is a real, dated public-API snapshot for <code>example.com</code>, captured on 28 December 2026 at approximately 18:28 UTC. It is historical evidence, not a live result.</p>
<section class="panel"><h2>DNS · Google Public DNS-over-HTTPS</h2><p class="meta">Checked 2026-12-28 18:28:35 UTC</p><ul><li>A: 2 answers; AAAA: 2 answers.</li><li>MX: 1 answer; TXT: 2 answers.</li><li>All four queried types returned NOERROR with answers (7 answers total).</li></ul><p><a href="/api/dns-lookup?domain=example.com&amp;types=A%2CAAAA%2CMX%2CTXT">Request current DNS data ↗</a></p></section>
<section class="panel"><h2>RDAP · authoritative registration data</h2><p class="meta">Checked 2026-12-28 18:28:35 UTC</p><ul><li>Record found for <code>example.com</code>; registry suffix <code>com</code>.</li><li>Registration event: 14 August 1995; expiration event: 13 August 2027.</li><li>Public status and nameserver metadata returned; personal registrant contacts are omitted.</li></ul><p><a href="/api/rdap-lookup?domain=example.com">Request current RDAP data ↗</a></p></section>
<section class="panel"><h2>TLS · pinned public IPv4 inspection</h2><p class="meta">Checked 2026-12-28 18:28:35 UTC</p><ul><li>Negotiated protocol: TLS 1.3.</li><li>Certificate was reported trusted, hostname-matched and valid.</li><li>Certificate expiry at capture: 22 February 2027 (56 days remaining at capture).</li></ul><p><a href="/api/tls-inspect?domain=example.com">Request current TLS data ↗</a></p></section>
<h2>How to interpret the evidence</h2><ul><li>DNS answers describe what a resolver returned at the check time; NOERROR with no answers is not the same as NXDOMAIN.</li><li>RDAP events describe public registration metadata and do not establish legal ownership.</li><li>TLS trust and hostname match are separate from a full security assessment.</li><li>Keep source names, timestamps, unavailable states and limitations with every derived report.</li></ul>
<p class="notice">Sources: <a href="https://dns.google/">Google Public DNS</a>, authoritative RDAP service discovered through <a href="https://www.iana.org/assignments/rdap-dns/rdap-dns.xhtml">IANA RDAP bootstrap</a>, and DomainScope's pinned TLS inspector. Fresh observations are available from the linked endpoints.</p>
<p><a href="/domain-report.html">Open Domain Intelligence Report ↗</a> · <a href="/MCP.md">Connect an AI agent ↗</a></p>`;
  return { ok: true, html: layout("How to Inspect a Domain", "A source-labelled, dated example of DNS, RDAP and TLS research for AI agents.", content, "domain-research-guide.html") };
}

async function domaIndex(req) {
  if (domaPage && Date.now() < domaPage.until) return { ok: true, html: domaPage.html };
  const result = await callJsonHandler(domaNamesHandler, req, { take: "25", skip: "0" });
  const data = result.body;
  const rows = result.statusCode === 200 && data?.ok && Array.isArray(data.items) ? data.items : [];
  const body = rows.length ? rows.map(item => `<tr><td><code>${escapeHtml(item.name)}</code></td><td>${escapeHtml(item.expiresAt || "—")}</td><td>${escapeHtml(item.tokenizedAt || "—")}</td><td>${escapeHtml(item.activeOffersCount ?? "—")}</td><td>${escapeHtml(item.transferLock === true ? "Locked" : item.transferLock === false ? "Unlocked" : "Not supplied")}</td></tr>`).join("") : "";
  const content = `<p class="eyebrow">DOMA MAINNET / READ-ONLY INDEX</p><h1>Doma domain index</h1>
<p>This page renders a bounded first page from DomainScope's Doma Mainnet Subgraph integration. It is read-only: no wallet connection, transfer, listing or transaction is available here.</p>
<p class="meta">Source: Doma Mainnet Subgraph · Retrieved: ${escapeHtml(formatDate(data?.checkedAt))}</p>
${rows.length ? `<section class="panel"><p><strong>${escapeHtml(data.totalCount ?? rows.length)}</strong> indexed records reported by the source; showing ${rows.length} records from the first page.</p><div class="table-scroll" role="region" aria-label="Doma domain index table" tabindex="0"><table><thead><tr><th>DOMAIN</th><th>EXPIRES</th><th>TOKENIZED</th><th>ACTIVE OFFERS</th><th>TRANSFER LOCK</th></tr></thead><tbody>${body}</tbody></table></div><p class="meta">Upstream pagination: page size ${escapeHtml(data.pageSize ?? "not supplied")}; total pages ${escapeHtml(data.totalPages ?? "not supplied")}.</p></section>` : `<section class="panel"><h2>Live Doma data unavailable</h2><p>The Doma Subgraph did not return a usable list during this request.</p><p>No domain records are fabricated or substituted. Try the read-only API again later.</p></section>`}
<p><a href="/api/doma-names?take=25&amp;skip=0">Open raw read-only JSON ↗</a> · <a href="/MCP.md">Use the Doma MCP tools ↗</a></p>
<p class="notice">Coverage limitation: this is one bounded indexed page, not a complete raw-chain inventory. Search relevance and upstream indexing can affect what appears. Absence from this page does not prove a domain does not exist.</p>`;
  const html = layout("Doma Domain Index", "A server-rendered, read-only page of indexed Doma domain records with source and retrieval time.", content, "doma-domain-index.html");
  if (rows.length) domaPage = { html, until: Date.now() + DOMA_PAGE_TTL_MS };
  return { ok: rows.length > 0, html };
}

async function tldFaq(req) {
  const result = await callJsonHandler(tldRegistryHandler, req, {});
  const data = result.body;
  const domains = result.statusCode === 200 && data?.ok && Array.isArray(data.domains) ? data.domains : [];
  const wanted = ["com", "net", "org", "xyz", "app", "dev"];
  const records = wanted.map(name => domains.find(item => String(item.name).toLowerCase() === name)).filter(Boolean);
  const rows = records.map(item => `<tr><td><code>.${escapeHtml(item.name)}</code></td><td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.type)}</td><td>${escapeHtml(item.manager || "Not supplied")}</td><td>${escapeHtml(item.nameserverCount)}</td><td>${escapeHtml(item.dsRecordCount)}</td></tr>`).join("");
  const activeCount = domains.filter(item => String(item.status).toLowerCase() === "active").length;
  const content = `<p class="eyebrow">IANA ROOT ZONE / DATA-DRIVEN FAQ</p><h1>Top-level domain FAQ</h1>
<p>This page answers basic TLD questions using the current IANA Root Zone dataset returned by DomainScope. It does not describe retail registration prices or whether a second-level domain is available.</p>
<p class="meta">Source: <a href="https://data.iana.org/TLD/v1/tlds.json">IANA Root Zone TLD dataset</a> · Source generated: ${escapeHtml(formatDate(data?.sourceGeneratedAt))} · Retrieved: ${escapeHtml(formatDate(data?.retrievedAt))}</p>
${domains.length ? `<section class="panel"><p>The dataset contains <strong>${domains.length}</strong> TLD records; <strong>${activeCount}</strong> are marked active in the returned data.</p><div class="table-scroll" role="region" aria-label="IANA TLD FAQ data table" tabindex="0"><table><thead><tr><th>TLD</th><th>STATUS</th><th>TYPE</th><th>REGISTRY MANAGER</th><th>NS</th><th>DS</th></tr></thead><tbody>${rows}</tbody></table></div></section>` : `<section class="panel"><h2>IANA data unavailable</h2><p>The IANA dataset did not return a usable response.</p><p>No registry values are invented; retry when the source is available.</p></section>`}
<h2>Frequently asked questions</h2>
<section class="panel"><h2>What is a TLD?</h2><p>A top-level domain is the rightmost label in a DNS name, such as <code>com</code> in <code>example.com</code>. The IANA Root Zone dataset describes delegated top-level domains.</p></section>
<section class="panel"><h2>Does an active TLD mean a domain name is available?</h2><p>No. An active TLD record describes the top-level delegation. It does not establish whether a particular second-level name can be registered.</p></section>
<section class="panel"><h2>What do nameserver and DS counts mean?</h2><p>Nameserver count reflects nameserver entries in the IANA TLD record. DS count reflects delegation signer records in that record. Neither count alone measures the security or reliability of an individual domain.</p></section>
<section class="panel"><h2>Where do the records come from?</h2><p>From IANA's public Root Zone TLD JSON dataset. DomainScope preserves the source-generated and retrieval timestamps so readers can distinguish the dataset's own timestamp from when DomainScope fetched it.</p></section>
<p><a href="/api/tld-registry">Open current IANA JSON dataset ↗</a> · <a href="/tlds.html">Open TLD Explorer ↗</a></p>`;
  return { ok: domains.length > 0, html: layout("TLD FAQ from IANA Data", "Frequently asked questions about top-level domains backed by current IANA Root Zone dataset metadata.", content, "iana-tld-faq.html") };
}

const PAGES = {
  // Browser clients revalidate; Vercel/CDN may cache only for the bounded shared TTL.
  // Avoid stale-while-revalidate because each page embeds a source retrieval timestamp.
  "domain-guide": { render: domainGuide, cache: "public, max-age=0, s-maxage=86400, must-revalidate" },
  "doma-index": { render: domaIndex, cache: "public, max-age=0, s-maxage=300, must-revalidate" },
  "tld-faq": { render: tldFaq, cache: "public, max-age=0, s-maxage=21600, must-revalidate" }
};

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).end("Method not allowed");
  }
  const name = String(req.query?.page || "");
  if (!Object.hasOwn(PAGES, name)) return res.status(404).end("Not found");

  const { ok, html } = await PAGES[name].render(req);
  // A source outage must not be cached or indexed as the page's content.
  res.setHeader("Cache-Control", ok ? PAGES[name].cache : "no-store");
  if (!ok) res.setHeader("Retry-After", "300");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  return res.status(ok ? 200 : 503).send(html);
}
