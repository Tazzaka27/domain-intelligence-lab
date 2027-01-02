export const IANA_SOURCE = "https://data.iana.org/TLD/v1/tlds.json";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let cached = null;
let cacheUntil = 0;
let pending = null;

function isCompleteActiveTld(item) {
  return item &&
    typeof item.name === "string" && /^[a-z0-9-]{1,63}$/i.test(item.name) &&
    String(item.status || "").toLowerCase() === "active" &&
    typeof item.type === "string" && item.type.trim().length > 0 &&
    typeof item.manager?.organization === "string" && item.manager.organization.trim().length > 0 &&
    typeof item.last_updated === "string" && item.last_updated.trim().length > 0 &&
    Array.isArray(item.nameservers) && item.nameservers.length > 0 &&
    item.nameservers.every(server => typeof server?.name === "string" && server.name.trim().length > 0);
}

export async function loadTldPages({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (cached && now < cacheUntil) return cached;
  if (pending) return pending;

  pending = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetchImpl(IANA_SOURCE, { headers: { Accept: "application/json" }, signal: controller.signal });
      if (!response.ok) throw new Error("IANA registry unavailable");
      const source = await response.json();
      if (!Array.isArray(source?.domains)) throw new Error("Invalid IANA registry format");

      const domains = source.domains.filter(isCompleteActiveTld).sort((a, b) => a.name.localeCompare(b.name));
      if (!domains.length) throw new Error("IANA returned no complete active TLD records");

      cached = {
        generatedAt: source.meta?.generated || null,
        sourceUrl: IANA_SOURCE,
        retrievedAt: new Date(now).toISOString(),
        domains
      };
      cacheUntil = now + CACHE_TTL_MS;
      return cached;
    } finally {
      clearTimeout(timeout);
    }
  })().finally(() => { pending = null; });
  return pending;
}

export async function loadIanaTldRecord(name, options = {}) {
  const rawName = String(name || "").toLowerCase();
  const normalized = rawName.startsWith(".") ? rawName.slice(1) : rawName;
  if (!/^[a-z0-9-]{1,63}$/.test(normalized)) return null;
  const data = await loadTldPages(options);
  return data.domains.find(item => item.name.toLowerCase() === normalized) || null;
}

export function resetTldPagesCacheForTests() {
  cached = null;
  cacheUntil = 0;
  pending = null;
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function shell({ title, description, canonical, content }) {
  return "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"description\" content=\"" + escapeHtml(description) + "\">\n<meta name=\"theme-color\" content=\"#07111b\">\n<title>" + escapeHtml(title) + "</title>\n<link rel=\"canonical\" href=\"" + escapeHtml(canonical) + "\">\n<link rel=\"stylesheet\" href=\"/assets/styles.css\">\n<link rel=\"stylesheet\" href=\"/assets/design-system.css\">\n<link rel=\"stylesheet\" href=\"/assets/tld-pages.css\">\n<link rel=\"icon\" type=\"image/png\" href=\"/assets/domainscope-logo.png\">\n<meta property=\"og:title\" content=\"" + escapeHtml(title) + "\">\n<meta property=\"og:description\" content=\"" + escapeHtml(description) + "\">\n<meta property=\"og:url\" content=\"" + escapeHtml(canonical) + "\">\n<meta property=\"og:image\" content=\"https://www.domainscopelab.xyz/assets/domainscope-logo.png\">\n<script defer src=\"/assets/site-shell.js\"></script>\n<script defer src=\"/assets/tld-directory.js\"></script>\n</head>\n<body>\n<header class=\"site-header\">\n<a class=\"brand\" href=\"/\" aria-label=\"DomainScope home\"><img class=\"brand-logo\" src=\"/assets/domainscope-logo.png\" alt=\"DomainScope\"><span>DomainScope<span class=\"brand-dot\">.</span></span></a>\n<nav class=\"main-nav\" aria-label=\"Main navigation\"><a href=\"/market.html\">Market Review</a><a href=\"/domain-tools.html\">Domain Tools</a><a href=\"/doma.html\">Wallet Explorer</a><a href=\"/agent-hub.html\">Agents</a></nav>\n</header>\n<main class=\"tld-content\">" + content + "</main>\n<footer class=\"site-footer\"><a class=\"brand\" href=\"/\"><img class=\"brand-logo\" src=\"/assets/domainscope-logo.png\" alt=\"DomainScope\"><span>DomainScope<span class=\"brand-dot\">.</span></span></a><p>© <span id=\"year\"></span> DomainScope. Independent domain intelligence.</p><nav class=\"ds-footer-links\" aria-label=\"Footer\"><a href=\"/about.html\">About</a><a href=\"/streak.html\">Research streak</a><a href=\"/privacy.html\">Privacy</a><a href=\"/security.html\">Security</a></nav></footer>\n</body>\n</html>";
}

function typeLabel(type) {
  const labels = { generic: "Generic (gTLD)", "country-code": "Country-code (ccTLD)", "special-use": "Special-use" };
  return labels[type] || type.replace(/-/g, " ").replace(/\b\w/g, char => char.toUpperCase());
}

function typeDescription(type) {
  const descriptions = {
    generic: "A generic top-level domain is used for broad or purpose-based namespaces. Registration rules and eligibility are set by its registry and registrars.",
    "country-code": "A country-code top-level domain is associated with a country or territory. Local eligibility and registration rules are set by its registry.",
    "special-use": "A special-use domain is reserved for a defined technical or policy purpose. It is not necessarily available for ordinary public registration."
  };
  return descriptions[type] || "IANA classifies this extension as " + typeLabel(type) + ". Consult the registry for its specific registration policy.";
}

function formatDate(value) {
  if (!value) return "Not supplied by IANA";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not supplied by IANA" : date.toISOString().slice(0, 10);
}

function formatUsd(value, kind, price) {
  if (value === null || value === undefined || value === "") return "Not available";
  const number = Number(value);
  if (!Number.isFinite(number)) return "Not available";
  const registrationAndRenewalMissing = Number(price?.registration) === 0 && Number(price?.renewal) === 0;
  if (number === 0 && (kind === "registration" || kind === "renewal" || (kind === "transfer" && registrationAndRenewalMissing))) return "Not available";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(number);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function renderTldIndex(data) {
  const domains = Array.isArray(data?.domains) ? data.domains : [];
  const types = [...new Set(domains.map(item => item.type).filter(Boolean))].sort();
  const groups = new Map();
  for (const item of domains) {
    const letter = item.name[0].toUpperCase();
    if (!groups.has(letter)) groups.set(letter, []);
    groups.get(letter).push(item);
  }
  const typeOptions = types.map(type => '<option value="' + escapeHtml(type) + '">' + escapeHtml(typeLabel(type)) + '</option>').join("");
  const letters = Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index));
  const availableLetters = letters.filter(letter => groups.has(letter));
  const alpha = letters.map(letter => '<button type="button" data-open-letter="' + letter + '" aria-controls="tld-letter-' + letter + '" aria-expanded="false"' + (groups.has(letter) ? "" : " disabled") + '>' + letter + '</button>').join("");
  const sections = availableLetters.map(letter => {
    const items = groups.get(letter);
    return '<details class="tld-directory-group" id="tld-letter-' + letter + '">' +
      '<summary><span class="tld-directory-letter">' + letter + '</span><span class="tld-directory-summary-count">' + items.length.toLocaleString("en-US") + ' TLD' + (items.length === 1 ? '' : 's') + '</span><span class="tld-directory-chevron" aria-hidden="true">⌄</span></summary>' +
      '<div class="tld-directory-grid">' +
      items.map(item => '<a class="tld-card" data-tld-name="' + escapeHtml(item.name) + '" data-tld-type="' + escapeHtml(item.type) + '" data-tld-manager="' + escapeHtml(item.manager.organization) + '" href="/tld/' + encodeURIComponent(item.name) + '"><span class="tld-card-name">.' + escapeHtml(item.name) + '</span><span class="tld-card-type">' + escapeHtml(typeLabel(item.type)) + '</span><span class="tld-card-manager">' + escapeHtml(item.manager.organization) + '</span><span class="tld-card-meta">' + item.nameservers.length + ' nameservers · ' + (Array.isArray(item.rdap_base_urls) && item.rdap_base_urls.length ? "RDAP available" : "No RDAP listed") + '</span><span class="tld-card-link">View registry record →</span></a>').join("") +
      '</div></details>';
  }).join("");
  const title = "Active TLD Registry Directory (" + domains.length.toLocaleString("en-US") + ") | DomainScope";
  const description = "Browse " + domains.length.toLocaleString("en-US") + " active top-level domain registry records with IANA-published types, managers, nameservers and RDAP references.";
  const content = '<p class="eyebrow">REFERENCE / IANA ROOT ZONE DATA</p><h1>Active TLD Registry Directory</h1><p class="tld-lead">Explore every active TLD record that includes the core IANA registry fields required for a useful reference page.</p><p class="tld-meta">' + domains.length.toLocaleString("en-US") + ' active records · IANA dataset generated ' + escapeHtml(data.generatedAt || "date not supplied") + ' · Retrieved ' + escapeHtml(data.retrievedAt) + '</p><section class="tld-directory-controls" aria-label="Search and filter TLDs"><label for="tld-directory-search">Search TLD or registry manager<input id="tld-directory-search" type="search" placeholder="Search .com, .id or a registry name" autocomplete="off"></label><label for="tld-directory-type">TLD type<select id="tld-directory-type"><option value="all">All types</option>' + typeOptions + '</select></label><p id="tld-directory-count" role="status" aria-live="polite">Showing ' + domains.length.toLocaleString("en-US") + ' active TLDs</p></section><nav class="tld-directory-alpha" aria-label="Browse TLDs by first letter">' + alpha + '</nav><div class="tld-directory-results">' + sections + '</div><section class="tld-source"><h2>Source and completeness</h2><p>Records are sourced from the IANA machine-readable Root Zone Database. The directory includes active records with a TLD name, type, registry manager, last-updated date and at least one named authoritative nameserver. Delegation dates and RDAP URLs are shown only when IANA supplies them; missing optional fields are not inferred.</p><p>Inactive records and records missing required registry fields are excluded from this index and do not receive detail pages.</p><a href="https://www.iana.org/domains/root/db" rel="noopener noreferrer">IANA Root Zone Database</a> · <a href="' + IANA_SOURCE + '" rel="noopener noreferrer">Machine-readable IANA data</a></section>';
  return shell({ title, description, canonical: "https://www.domainscopelab.xyz/tld/", content });
}

export function renderTldDetail(item, data, { price = null, providerName = "Porkbun" } = {}) {
  const rawName = String(item?.name || "").toLowerCase();
  const name = escapeHtml(rawName);
  const label = "." + name;
  const manager = item.manager?.organization || "Not listed by IANA";
  const type = item.type || "Not listed";
  const nameservers = Array.isArray(item.nameservers) ? item.nameservers : [];
  const rdapUrls = Array.isArray(item.rdap_base_urls) ? item.rdap_base_urls.map(safeHttpUrl).filter(Boolean) : [];
  const nameserverWord = nameservers.length === 1 ? "nameserver" : "nameservers";
  const title = label + " TLD Registry, Nameservers & RDAP | DomainScope";
  const description = "IANA registry profile for " + label + " (" + typeLabel(type) + "): " + manager + ", " + nameservers.length + " authoritative " + nameserverWord + " and " + (rdapUrls.length ? "RDAP support" : "no RDAP URL listed") + ".";
  const nsRows = nameservers.map(server => {
    const serverName = String(server.name || "");
    const ips = [...(Array.isArray(server.ipv4) ? server.ipv4 : []), ...(Array.isArray(server.ipv6) ? server.ipv6 : [])];
    return '<li><div class="tld-ns-main"><code>' + escapeHtml(serverName) + '</code><button type="button" class="tld-copy-button" data-copy="' + escapeHtml(serverName) + '">Copy name</button></div>' + (ips.length ? "<span>" + escapeHtml(ips.join(" · ")) + "</span>" : "<span>IP addresses not listed by IANA</span>") + "</li>";
  }).join("");
  const rdapContent = rdapUrls.length ? rdapUrls.map(url => '<div class="tld-rdap-row"><a href="' + escapeHtml(url) + '" rel="noopener noreferrer">' + escapeHtml(url) + '</a><button type="button" class="tld-copy-button" data-copy="' + escapeHtml(url) + '">Copy URL</button></div>').join("") : "<p>Not published in this IANA record.</p>";
  const related = (data.domains || []).filter(candidate => candidate.name !== item.name && (candidate.type === item.type || candidate.manager?.organization === manager)).sort((a, b) => Number(b.manager?.organization === manager) - Number(a.manager?.organization === manager) || a.name.localeCompare(b.name)).slice(0, 8);
  const relatedHtml = related.length ? '<section class="tld-related"><h2>Related TLDs</h2><div>' + related.map(candidate => '<a href="/tld/' + encodeURIComponent(candidate.name) + '"><strong>.' + escapeHtml(candidate.name) + '</strong><span>' + escapeHtml(typeLabel(candidate.type)) + " · " + escapeHtml(candidate.manager.organization) + "</span></a>").join("") + "</div></section>" : "";
  const priceHtml = price ? '<section class="tld-price-panel"><p class="eyebrow">STANDARD REGISTRAR PRICE REFERENCE</p><h2>' + escapeHtml(providerName) + ' price schedule</h2><div class="tld-price-grid"><div><span>Registration</span><strong>' + formatUsd(price.registration, "registration", price) + '</strong></div><div><span>Renewal</span><strong>' + formatUsd(price.renewal, "renewal", price) + '</strong></div><div><span>Transfer</span><strong>' + formatUsd(price.transfer, "transfer", price) + '</strong></div></div><p>Standard non-premium USD references. Final availability and checkout pricing must be confirmed with the registrar.</p><a class="button" href="/market/' + encodeURIComponent(rawName) + '">Open ' + label + ' Market Review</a></section>' : '<section class="tld-price-panel"><p class="eyebrow">STANDARD PRICE REFERENCE</p><h2>No matching registrar price listed</h2><p>DomainScope does not have a standard Porkbun price for this TLD in the current catalog. This does not indicate registration availability.</p><a href="/market/">Browse priced extensions</a></section>';
  const delegation = formatDate(item.events?.delegation);
  const content = '<nav class="tld-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>›</span><a href="/tld/">TLD Directory</a><span>›</span><span aria-current="page">' + label + '</span></nav><p class="eyebrow">IANA REGISTRY RECORD</p><h1>' + label + ' TLD</h1><p class="tld-lead">' + escapeHtml(typeDescription(type)) + '</p><section class="tld-summary"><h2>Registry summary</h2><p>' + label + ' is an active ' + escapeHtml(typeLabel(type)) + ' managed by ' + escapeHtml(manager) + '. IANA lists ' + nameservers.length + ' authoritative ' + nameserverWord + ' and ' + (rdapUrls.length ? "publishes an RDAP service" : "does not list an RDAP service") + '.</p><div class="tld-facts"><section><span class="tld-fact-label">Registry status</span><strong>Active</strong></section><section><span class="tld-fact-label">TLD type</span><strong>' + escapeHtml(typeLabel(type)) + '</strong></section><section><span class="tld-fact-label">Registry manager</span><strong>' + escapeHtml(manager) + '</strong></section><section><span class="tld-fact-label">Delegation date</span><strong>' + escapeHtml(delegation) + '</strong></section><section><span class="tld-fact-label">Authoritative nameservers</span><strong>' + nameservers.length + '</strong></section><section><span class="tld-fact-label">RDAP support</span><strong>' + (rdapUrls.length ? "Published by IANA" : "Not listed by IANA") + '</strong></section><section><span class="tld-fact-label">Last updated by IANA</span><strong>' + escapeHtml(formatDate(item.last_updated)) + '</strong></section><section><span class="tld-fact-label">DS records</span><strong>' + (Array.isArray(item.ds_records) ? item.ds_records.length : 0) + '</strong></section></div></section>' + priceHtml + '<section class="tld-ns"><h2>Authoritative nameservers</h2><p>Nameserver hostnames and IP addresses are shown only when supplied by IANA.</p><ul>' + nsRows + '</ul></section><section class="tld-rdap-panel"><h2>RDAP service</h2>' + rdapContent + '<p><a href="/rdap.html">Open DomainScope RDAP Lookup</a></p></section><section class="tld-tools-panel"><h2>Related domain tools</h2><a href="/rdap.html">RDAP Lookup</a><a href="/domain-report.html">Domain Report (DNS, RDAP and TLS)</a></section>' + relatedHtml + '<section class="tld-source"><h2>Sources and freshness</h2><p>IANA dataset generated: <strong>' + escapeHtml(data.generatedAt || "Date not supplied") + '</strong></p><p>Retrieved by DomainScope: <strong>' + escapeHtml(data.retrievedAt) + '</strong></p><p>Registry record last updated: <strong>' + escapeHtml(formatDate(item.last_updated)) + '</strong></p><p><a href="https://www.iana.org/domains/root/db/' + name + '" rel="noopener noreferrer">IANA ' + label + ' Root Zone record</a> · <a href="' + IANA_SOURCE + '" rel="noopener noreferrer">IANA machine-readable dataset</a></p><p>These details describe DNS root-zone delegation. They do not establish retail availability or ownership of a second-level domain.</p></section>';
  return shell({ title, description, canonical: "https://www.domainscopelab.xyz/tld/" + name, content });
}

export function renderTldError(status, title, message) {
  const content = '<p class="eyebrow">IANA ROOT-ZONE DIRECTORY</p><h1>' + escapeHtml(title) + '</h1><p class="tld-lead">' + escapeHtml(message) + '</p><p><a class="button" href="/tld/">Browse TLD directory</a> <a href="/market/">Domain Market Review</a></p>';
  return shell({ title: status + " · " + title + " | DomainScope", description: message, canonical: "https://www.domainscopelab.xyz/tld/", content });
}
