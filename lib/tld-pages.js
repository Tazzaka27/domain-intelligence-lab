export const FEATURED_TLDS = [
  "com", "net", "org", "info", "biz", "name", "pro", "xyz", "online", "site",
  "store", "tech", "app", "dev", "page", "cloud", "ai", "io", "co", "me",
  "tv", "us", "uk", "id", "de", "fr", "jp", "au", "ca", "in",
  "nl", "se", "ch", "es", "it", "br", "ru", "mobi", "travel", "club"
];
export const IANA_SOURCE = "https://data.iana.org/TLD/v1/tlds.json";
let cached = null;
let cachedAllDomains = null;
let cacheUntil = 0;
export async function loadTldPages({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (cached && now < cacheUntil) return cached;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetchImpl(IANA_SOURCE, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!response.ok) throw new Error("IANA registry unavailable");
    const source = await response.json();
    if (!Array.isArray(source?.domains)) throw new Error("Invalid IANA registry format");
    cachedAllDomains = source.domains;
    const byName = new Map(source.domains.map(item => [String(item.name || "").toLowerCase(), item]));
    const domains = FEATURED_TLDS.map(name => byName.get(name)).filter(item =>
      item && item.status === "active" && item.type && item.manager?.organization &&
      Array.isArray(item.nameservers) && item.nameservers.length > 0 &&
      item.nameservers.every(server => typeof server?.name === "string" && server.name.length > 0) &&
      typeof item.last_updated === "string"
    );
    cached = { generatedAt: source.meta?.generated || null, sourceUrl: IANA_SOURCE, retrievedAt: new Date(now).toISOString(), domains };
    cacheUntil = now + 86400000;
    return cached;
  } finally { clearTimeout(timeout); }
}
export async function loadIanaTldRecord(name, options = {}) {
  const rawName = String(name || "").toLowerCase();
  const normalized = rawName.startsWith(".") ? rawName.slice(1) : rawName;
  if (!/^[a-z0-9-]{1,63}$/.test(normalized)) return null;
  await loadTldPages(options);
  return cachedAllDomains?.find(item => String(item?.name || "").toLowerCase() === normalized) || null;
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
function shell({ title, description, canonical, content }) {
  return "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"description\" content=\"" + escapeHtml(description) + "\">\n<meta name=\"theme-color\" content=\"#07111b\">\n<title>" + escapeHtml(title) + "</title>\n<link rel=\"canonical\" href=\"" + escapeHtml(canonical) + "\">\n<link rel=\"stylesheet\" href=\"/assets/styles.css\">\n<link rel=\"stylesheet\" href=\"/assets/design-system.css\">\n<link rel=\"stylesheet\" href=\"/assets/tld-pages.css\">\n<link rel=\"icon\" type=\"image/png\" href=\"/assets/domainscope-logo.png\">\n<meta property=\"og:title\" content=\"" + escapeHtml(title) + "\">\n<meta property=\"og:description\" content=\"" + escapeHtml(description) + "\">\n<meta property=\"og:url\" content=\"" + escapeHtml(canonical) + "\">\n<meta property=\"og:image\" content=\"https://www.domainscopelab.xyz/assets/domainscope-logo.png\">\n<script defer src=\"/assets/site-shell.js\"></script>\n</head>\n<body>\n<header class=\"site-header\">\n<a class=\"brand\" href=\"/\" aria-label=\"DomainScope home\"><img class=\"brand-logo\" src=\"/assets/domainscope-logo.png\" alt=\"DomainScope\"><span>DomainScope<span class=\"brand-dot\">.</span></span></a>\n<nav class=\"main-nav\" aria-label=\"Main navigation\"><a href=\"/market.html\">Market Review</a><a href=\"/domain-tools.html\">Domain Tools</a><a href=\"/doma.html\">Wallet Explorer</a><a href=\"/agent-hub.html\">Agents</a></nav>\n</header>\n<main class=\"tld-content\">" + content + "</main>\n<footer class=\"site-footer\"><a class=\"brand\" href=\"/\"><img class=\"brand-logo\" src=\"/assets/domainscope-logo.png\" alt=\"DomainScope\"><span>DomainScope<span class=\"brand-dot\">.</span></span></a><p>© <span id=\"year\"></span> DomainScope. Independent domain intelligence.</p><nav class=\"ds-footer-links\" aria-label=\"Footer\"><a href=\"/about.html\">About</a><a href=\"/streak.html\">Research streak</a><a href=\"/privacy.html\">Privacy</a><a href=\"/security.html\">Security</a></nav></footer>\n</body>\n</html>";
}
export function renderTldIndex(data) {
  const cards = data.domains.map(item => "<a class=\"tld-card\" href=\"/tld/" + escapeHtml(item.name) + "\"><span class=\"tld-card-name\">." + escapeHtml(item.name) + "</span><span class=\"tld-card-type\">" + escapeHtml(item.type) + "</span><span class=\"tld-card-manager\">" + escapeHtml(item.manager.organization) + "</span><span class=\"tld-card-link\">View registry record →</span></a>").join("");
  const title = "TLD Directory: Popular Domain Extensions | DomainScope";
  const description = "Browse " + data.domains.length + " popular top-level domains with registry managers, authoritative nameservers and RDAP data from IANA.";
  const content = "<p class=\"eyebrow\">REFERENCE / IANA ROOT ZONE DATA</p><h1>Top-Level Domain Directory</h1><p class=\"tld-lead\">Registry reference pages for popular domain extensions. Each page is rendered from IANA's published root-zone data and includes its source date.</p><p class=\"tld-meta\">Showing " + data.domains.length + " active extensions · IANA dataset generated " + escapeHtml(data.generatedAt || "date not supplied") + " · Retrieved " + escapeHtml(data.retrievedAt) + "</p><section class=\"tld-grid\" aria-label=\"Popular top-level domains\">" + cards + "</section><section class=\"tld-source\"><h2>Source and scope</h2><p>Registry facts are taken from IANA's machine-readable Root Zone Database. This directory is a curated set of popular extensions, not a complete list of all delegated TLDs. Missing IANA fields are not inferred or filled with estimates.</p><a href=\"https://www.iana.org/domains/root/db\" rel=\"noopener noreferrer\">IANA Root Zone Database</a> · <a href=\"" + IANA_SOURCE + "\" rel=\"noopener noreferrer\">Machine-readable IANA data</a></section>";
  return shell({ title, description, canonical: "https://www.domainscopelab.xyz/tld/", content });
}
export function renderTldDetail(item, data) {
  const rawName = String(item?.name || "").toLowerCase();
  const name = escapeHtml(rawName), label = "." + name;
  const manager = item?.manager?.organization || "Not listed by IANA";
  const type = item?.type || "Not listed";
  const status = item?.status || "Not listed";
  const nameserverItems = Array.isArray(item?.nameservers) ? item.nameservers : [];
  const rdapUrls = Array.isArray(item?.rdap_base_urls) ? item.rdap_base_urls : [];
  const title = label + " TLD Registry, Nameservers & RDAP | DomainScope";
  const description = "IANA registry details for " + label + ": " + type + " TLD, " + manager + ", authoritative nameservers.";
  const nameservers = nameserverItems.map(server => "<li><code>" + escapeHtml(server?.name || "Name not listed") + "</code>" + (server?.ipv4?.length ? "<span>IPv4: " + escapeHtml(server.ipv4.join(", ")) + "</span>" : "") + (server?.ipv6?.length ? "<span>IPv6: " + escapeHtml(server.ipv6.join(", ")) + "</span>" : "") + "</li>").join("");
  const rdap = rdapUrls.length ? rdapUrls.map(url => "<a href=\"" + escapeHtml(url) + "\" rel=\"noopener noreferrer\">" + escapeHtml(url) + "</a>").join("<br>") : "Not published in the IANA record";
  const delegation = item?.events?.delegation ? escapeHtml(item.events.delegation) : "Not supplied by IANA";
  const content = "<p class=\"eyebrow\">IANA REGISTRY RECORD</p><p class=\"tld-back\"><a href=\"/tld/\">← All featured TLDs</a></p><h1>" + label + " TLD</h1><p class=\"tld-lead\">Authoritative root-zone registry facts for the " + label + " extension, sourced from IANA.</p><div class=\"tld-facts\"><section><span class=\"tld-fact-label\">TLD type</span><strong>" + escapeHtml(type) + "</strong></section><section><span class=\"tld-fact-label\">Registry manager</span><strong>" + escapeHtml(manager) + "</strong></section><section><span class=\"tld-fact-label\">Registry status</span><strong>" + escapeHtml(status) + "</strong></section><section><span class=\"tld-fact-label\">Delegated</span><strong>" + delegation + "</strong></section><section><span class=\"tld-fact-label\">IANA record last updated</span><strong>" + escapeHtml(item?.last_updated || "Not supplied by IANA") + "</strong></section><section><span class=\"tld-fact-label\">RDAP server</span><strong>" + rdap + "</strong></section></div><section class=\"tld-ns\"><h2>Authoritative nameservers</h2><p>" + nameserverItems.length + " nameservers listed in IANA's root-zone data.</p><ul>" + nameservers + "</ul></section><section class=\"tld-source\"><h2>Sources and freshness</h2><p>IANA dataset generated: <strong>" + escapeHtml(data.generatedAt || "Date not supplied") + "</strong></p><p>Retrieved by DomainScope: <strong>" + escapeHtml(data.retrievedAt) + "</strong></p><p>Registry record last updated: <strong>" + escapeHtml(item?.last_updated || "Not supplied by IANA") + "</strong></p><p><a href=\"https://www.iana.org/domains/root/db/" + name + "\" rel=\"noopener noreferrer\">IANA " + label + " Root Zone record</a> · <a href=\"" + IANA_SOURCE + "\" rel=\"noopener noreferrer\">IANA machine-readable dataset</a></p><p>RDAP is shown only when IANA publishes a base URL. Nameserver and registry details describe root-zone delegation; they do not establish retail availability or ownership of a second-level domain.</p></section>";
  return shell({ title, description, canonical: "https://www.domainscopelab.xyz/tld/" + name, content });
}

export function renderTldError(status, title, message) {
  const content = "<p class=\"eyebrow\">IANA ROOT-ZONE DIRECTORY</p><h1>" + escapeHtml(title) + "</h1><p class=\"tld-lead\">" + escapeHtml(message) + "</p><p><a class=\"button\" href=\"/tld/\">Browse TLD directory</a> <a href=\"/market/\">Domain Market Review</a></p>";
  return shell({ title: status + " · " + title + " | DomainScope", description: message, canonical: "https://www.domainscopelab.xyz/tld/", content });
}
