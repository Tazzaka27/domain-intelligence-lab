import { escapeHtml } from "./tld-pages.js";

const SITE = "https://www.domainscopelab.xyz";

function formatUsd(value, kind = "") {
  if (value === null || value === undefined || value === "") return "Not provided";
  const number = Number(value);
  if (!Number.isFinite(number) || ((kind === "registration" || kind === "renewal") && number === 0)) return "Not provided";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(number);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not provided" : date.toLocaleString("en-US", {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short"
  });
}

function shell({ title, description, canonical, content }) {
  return "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"description\" content=\"" + escapeHtml(description) + "\">\n<meta name=\"theme-color\" content=\"#07111b\">\n<title>" + escapeHtml(title) + "</title>\n<link rel=\"canonical\" href=\"" + escapeHtml(canonical) + "\">\n<link rel=\"stylesheet\" href=\"/assets/styles.css\">\n<link rel=\"stylesheet\" href=\"/assets/design-system.css\">\n<link rel=\"stylesheet\" href=\"/assets/market.css\">\n<link rel=\"icon\" type=\"image/png\" href=\"/assets/domainscope-logo.png\">\n<meta property=\"og:title\" content=\"" + escapeHtml(title) + "\">\n<meta property=\"og:description\" content=\"" + escapeHtml(description) + "\">\n<meta property=\"og:url\" content=\"" + escapeHtml(canonical) + "\">\n<meta property=\"og:image\" content=\"https://www.domainscopelab.xyz/assets/domainscope-logo.png\">\n<script defer src=\"/assets/site-shell.js\"></script>\n</head>\n<body>\n<header class=\"site-header\">\n<a class=\"brand\" href=\"/\" aria-label=\"DomainScope home\"><img class=\"brand-logo\" src=\"/assets/domainscope-logo.png\" alt=\"DomainScope\"><span>DomainScope<span class=\"brand-dot\">.</span></span></a>\n<nav class=\"main-nav\" aria-label=\"Main navigation\"><a href=\"/market.html\" aria-current=\"page\">Market Review</a><a href=\"/domain-tools.html\">Domain Tools</a><a href=\"/doma.html\">Wallet Explorer</a><a href=\"/agent-hub.html\">Agents</a></nav>\n</header>\n<main class=\"market-detail\">" + content + "</main>\n<footer class=\"site-footer\"><a class=\"brand\" href=\"/\"><img class=\"brand-logo\" src=\"/assets/domainscope-logo.png\" alt=\"DomainScope\"><span>DomainScope<span class=\"brand-dot\">.</span></span></a><p>© <span id=\"year\"></span> DomainScope. Independent domain intelligence.</p><nav class=\"ds-footer-links\" aria-label=\"Footer\"><a href=\"/about.html\">About</a><a href=\"/streak.html\">Research streak</a><a href=\"/privacy.html\">Privacy</a><a href=\"/security.html\">Security</a></nav></footer>\n</body>\n</html>";
}

export function renderMarketDetail({ extension, price, provider, ianaRecord = null, extensions = [] }) {
  const ext = String(extension || "").toLowerCase();
  const label = "." + ext;
  const title = "Domain Market Review: " + label + " Registration, Renewal & Transfer Prices | DomainScope";
  const description = "See current standard " + label + " registration, renewal and transfer prices from " + provider.name + ", plus registry reference data when published by IANA.";
  const checkedAt = formatDate(provider.checkedAt);
  const priceCards = [
    ["Registration", price.registration, "registration"],
    ["Renewal", price.renewal, "renewal"],
    ["Transfer", price.transfer, "transfer"]
  ].map(([labelText, value, kind]) =>
    "<section class=\"market-price-card\"><span>" + labelText + "</span><strong>" + formatUsd(value, kind) + "</strong><small>USD</small></section>"
  ).join("");

  let registrySection;
  if (ianaRecord) {
    const manager = ianaRecord.manager?.organization || "Not listed by IANA";
    const nameservers = Array.isArray(ianaRecord.nameservers) ? ianaRecord.nameservers.length : 0;
    const status = ianaRecord.status || "Not listed";
    const type = ianaRecord.type || "Not listed";
    registrySection = "<section class=\"market-registry\"><p class=\"eyebrow\">IANA ROOT-ZONE REFERENCE</p><h2>Registry information for " + label + "</h2><div class=\"market-registry-grid\"><div><span>Status</span><strong>" + escapeHtml(status) + "</strong></div><div><span>Type</span><strong>" + escapeHtml(type) + "</strong></div><div><span>Registry manager</span><strong>" + escapeHtml(manager) + "</strong></div><div><span>Root nameservers</span><strong>" + nameservers + "</strong></div></div><a href=\"/tld/" + encodeURIComponent(ext) + "\">Open IANA registry detail ↗</a></section>";
  } else {
    registrySection = "<section class=\"market-registry\"><p class=\"eyebrow\">REGISTRY REFERENCE</p><h2>No matching IANA root-zone record</h2><p>This extension is priced by the registrar, but DomainScope did not find a matching record in IANA's root-zone dataset. Some registrar-listed extensions are not standalone root-zone TLDs. This does not indicate availability or validity of a specific domain.</p></section>";
  }

  const preferred = ["com", "net", "org", "co", "io", "ai", "app", "dev", "me", "xyz", "shop", "store", "online", "tech"];
  const extensionSet = new Set(extensions);
  const related = [
    ...preferred.filter(value => extensionSet.has(value) && value !== ext),
    ...extensions.filter(value => value !== ext && !preferred.includes(value)).sort()
  ];
  const nearby = related.slice(0, 8);
  const relatedLinks = nearby.map(value => {
    const candidatePrice = provider.prices?.[value];
    const registration = Number(candidatePrice?.registration);
    const renewal = Number(candidatePrice?.renewal);
    const renewalGap = Number.isFinite(registration) && registration > 0 && Number.isFinite(renewal) && renewal > 0 && renewal > registration
      ? " · renewal +" + formatUsd((renewal - registration).toFixed(2))
      : "";
    return "<a href=\"/market/" + encodeURIComponent(value) + "\">." + escapeHtml(value) + "<small>" +
      formatUsd(candidatePrice?.registration, "registration") + " registration · " + formatUsd(candidatePrice?.renewal, "renewal") + " renewal" +
      escapeHtml(renewalGap) + "</small></a>";
  }).join("");
  const relatedSection = relatedLinks ? "<section class=\"market-related\"><h2>Popular alternatives</h2><p>Compare both first-year registration and renewal costs. A lower registration price does not necessarily mean lower long-term cost.</p><div>" + relatedLinks + "</div><a href=\"/market/\">Browse A–Z directory</a></section>" : "";
  const content = "<p class=\"eyebrow\">DOMAIN MARKET REVIEW / REGISTRAR PRICE REFERENCE</p><p class=\"market-back\"><a href=\"/market.html\">← Back to Domain Market Review</a></p><h1>" + label + " domain prices</h1><p class=\"market-detail-lead\">A clear view of the standard price schedule published by " + escapeHtml(provider.name) + ". The registrar confirms the final price and availability at checkout.</p><div class=\"market-price-grid\">" + priceCards + "</div><p class=\"market-price-meta\">Price checked: <strong>" + escapeHtml(checkedAt) + "</strong> · Currency: USD · Source: <a href=\"" + escapeHtml(provider.sourceUrl) + "\" rel=\"noopener noreferrer\">" + escapeHtml(provider.name) + " public pricing API</a></p><div class=\"market-notice\"><strong>Important:</strong> These are default, non-premium price references. Premium names, promotions, taxes, registry rules and checkout-specific conditions may change the final amount. Prices are cached by DomainScope for up to 24 hours.</div><p class=\"market-buy-row\"><a class=\"button\" href=\"https://porkbun.com/products/domains?search=yourname." + encodeURIComponent(ext) + "\" target=\"_blank\" rel=\"noopener noreferrer\">Open Porkbun domain search ↗</a></p>" + registrySection + relatedSection + "<section class=\"market-methodology\"><h2>How to read this page</h2><p>Registration is the initial term price. Renewal is the standard renewal price. Transfer is the published transfer-in price; eligibility and included term depend on the registry and registrar checkout.</p><p>DomainScope is an independent information and referral interface. It does not register domains, collect payment, or represent that it is an authorized reseller or partner of Porkbun. Registration and payment take place directly with the registrar.</p></section>";
  return shell({ title, description, canonical: SITE + "/market/" + encodeURIComponent(ext), content });
}


export function renderMarketIndex(catalog) {
  const provider = catalog.providers.find(item => item.id === "porkbun");
  const extensions = Object.keys(provider?.prices || {}).sort();
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const nav = letters.map(letter => "<a href=\"#letter-" + letter + "\">" + letter + "</a>").join("");
  const sections = letters.map(letter => {
    const items = extensions.filter(ext => ext[0].toUpperCase() === letter);
    if (!items.length) return "";
    return "<section class=\"market-directory-letter\" id=\"letter-" + letter + "\"><h2>" + letter + "</h2><div class=\"market-directory-links\">" +
      items.map(ext => "<a href=\"/market/" + encodeURIComponent(ext) + "\">." + escapeHtml(ext) + "</a>").join("") +
      "</div></section>";
  }).join("");
  const content = "<p class=\"eyebrow\">DOMAINSCOPE / REGISTRAR PRICE DIRECTORY</p><h1>Domain extension price directory</h1><p class=\"market-detail-lead\">" + extensions.length + " extensions with published standard Porkbun prices. Missing fields are not estimated.</p><nav class=\"market-alpha-nav\" aria-label=\"Browse alphabetically\">" + nav + "</nav>" + sections + "<p class=\"market-back\"><a href=\"/market.html\">Back to Domain Market Review</a></p>";
  return shell({ title: "Domain Extension Price Directory | DomainScope", description: "Browse every extension with a published standard Porkbun price.", canonical: SITE + "/market/", content });
}

export function renderMarketSitemap(catalog) {
  const urls = (catalog.extensions || []).map(extension =>
    "<url><loc>" + SITE + "/market/" + encodeURIComponent(extension) + "</loc><lastmod>" + escapeHtml((catalog.checkedAt || "").slice(0, 10)) + "</lastmod></url>"
  ).join("");
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">" + urls + "</urlset>";
}

export function renderMarketError(status, title, message) {
  const content = "<p class=\"eyebrow\">DOMAIN MARKET REVIEW</p><h1>" + escapeHtml(title) + "</h1><p class=\"market-detail-lead\">" + escapeHtml(message) + "</p><p><a class=\"button\" href=\"/market/\">Browse extension directory</a> <a href=\"/market.html\">Return to Market Review</a></p>";
  return shell({ title: status + " · " + title + " | DomainScope", description: message, canonical: SITE + "/market/", content });
}
