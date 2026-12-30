import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const pages = [
  "index.html", "about.html", "agent-hub.html", "docs.html",
  "domain-report.html", "domain-tools.html", "knowledge.html", "market.html", "network-pulse.html",
  "privacy.html", "rdap.html", "research.html", "security.html",
  "streak.html", "tlds.html", "doma.html"
];

const [htmlPages, designCss, app, pulseScript, ecosystemApi, domainReportScript] = await Promise.all([
  Promise.all(pages.map(read)),
  read("assets/design-system.css"),
  read("assets/app.js"),
  read("assets/network-pulse.js"),
  read("api/domain-ecosystem.js"),
  read("assets/domain-report.js")
]);

for (let i = 0; i < pages.length; i += 1) {
  if (pages[i] !== "research.html") assert.match(htmlPages[i], /assets\/site-shell\.js/, pages[i] + " must load the shared site shell");
  assert.match(htmlPages[i], /href=["']\/assets\/design-system\.css["']/,
    pages[i] + " must load the shared design system");
  assert.match(htmlPages[i], /href=["']\/assets\/styles\.css["']/,
    pages[i] + " must retain the original site stylesheet");
  if (pages[i] !== "research.html") {
    assert.ok(htmlPages[i].includes('<nav class="main-nav" aria-label="Main navigation">'), pages[i] + " must contain static main navigation");
    const primaryLabels = pages[i] === "market.html"
      ? ["Market Review", "Domain Tools", "Wallet Explorer", "Agents"]
      : ["Market", "Domain Tools", "Wallet Explorer", "Agents"];
    for (const label of primaryLabels) {
      assert.ok(htmlPages[i].includes(">" + label + "</a>"), pages[i] + " is missing navigation link " + label);
    }
    assert.ok(htmlPages[i].includes('<nav class="ds-footer-links" aria-label="Footer">'), pages[i] + " must contain static footer navigation");
    for (const label of ["About","Research streak","Privacy","Security"]) {
      assert.ok(htmlPages[i].includes(">" + label + "</a>"), pages[i] + " is missing footer link " + label);
    }
  }
}

for (const page of ["rdap.html", "privacy.html", "security.html"]) {
  const html = htmlPages[pages.indexOf(page)];
  assert.ok(html.includes('src="/assets/analytics.js"'), page + " must load GA4 measurement without depending on the streak widget");
}
assert.match(designCss, /--ds-bg:\s*#07111b/i, "Design layer must preserve DomainScope navy");
assert.match(designCss, /--ds-panel:\s*#0d1c29/i, "Design layer must preserve DomainScope panel");
assert.match(designCss, /--ds-accent:\s*#5bd6c5/i, "Design layer must preserve turquoise accent");
assert.match(designCss, /--ds-blue:\s*#79b8ff/i, "Design layer must preserve blue accent");
assert.match(designCss, /@media\s*\(max-width:\s*760px\)/, "Design layer must include mobile navigation rules");
assert.match(designCss, /:focus-visible/, "Design layer must provide visible keyboard focus");
assert.match(designCss, /prefers-reduced-motion/, "Design layer must respect reduced motion preferences");
assert.doesNotMatch(app, /__domainScopePersistentNavigation|__domainScopeMiniRadio|history\\.pushState|popstate/,
  "Page navigation must use native browser loads and must not recreate the retired radio player");
const pulsePage = htmlPages[pages.indexOf("network-pulse.html")];
assert.match(pulsePage, /src=["']\/assets\/app\.js["']/,
  "Network Pulse must load the shared application behavior");
assert.match(pulsePage, /src=["']\/assets\/activity\.js["']/,
  "Network Pulse must load shared activity behavior");
assert.match(designCss, /\.site-header\.ds-mobile-nav-open \.main-nav/, "Design layer must expose the expanded mobile navigation");
assert.match(pulseScript, /RPC SOURCE/, "Network Pulse must display RPC source attribution");
assert.ok(pulseScript.includes('endsWith(".publicnode.com")'), "Network Pulse must restrict source links to PublicNode hosts");
assert.match(ecosystemApi, /source:\s*network\.rpc/, "Network Pulse API must provide its fixed RPC source");
assert.match(domainReportScript, /if \(generating \|\| !form\.isConnected\) return;/, "Domain Report must prevent overlapping generation requests");

const reportPage = htmlPages[pages.indexOf("domain-report.html")];
assert.match(reportPage, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/,
  "Domain Intelligence summary must use aligned desktop evidence cards");
assert.match(reportPage, /@media\(max-width:600px\)/,
  "Domain Intelligence evidence cards must stack cleanly on mobile");
assert.match(domainReportScript, /Redirect detected/,
  "HTTP redirects must be distinguished from ordinary HTTPS reachability");
assert.match(domainReportScript, /No indexed match/,
  "Empty Doma search results must be explained as no match, not source failure");
assert.match(domainReportScript, /does not mean a domain is secure or healthy/,
  "Report summary must not equate source responses with domain health");

assert.match(domainReportScript, /new AbortController\(\)/, "Domain Report must support cancellation of upstream requests");
assert.ok(domainReportScript.includes("signal });"), "Domain Report source requests must use the cancellation signal");
assert.match(domainReportScript, /domainscope:pagechange/, "Domain Report must cancel requests when navigating away");
assert.match(domainReportScript, /setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 1000\)/, "Domain Passport download URL must remain available while the browser starts the download");
assert.doesNotMatch(app, /doma-test-button|doma-connection-result/,
  "Removed Doma developer diagnostic must not retain a stale client handler");

const doma = htmlPages[pages.indexOf("doma.html")];
assert.doesNotMatch(doma, /id=["']doma-test-button["']|id=["']doma-connection-result["']/,
  "Public Doma Explorer must not show the removed connection diagnostic");

assert.doesNotMatch(app, /doma-test-button|doma-connection-result|doma-schema-button|doma-schema-result/,
  "Removed Doma connection and unused schema-test UI must not retain stale client handlers");
const domaApi = await read("api/doma-schema.js");
assert.match(domaApi, /DomainScopeHealthCheck/,
  "The agent-facing Doma health check must remain available");
assert.doesNotMatch(domaApi, /DomainScopeConnectionTest|connection test/,
  "The old website connection-test implementation must stay removed");
assert.match(await read("api/mcp.ts"), /domainscope_health/,
  "The read-only MCP health tool must remain available");
const routing = await read("vercel.json");
assert.doesNotMatch(routing, /doma-status/,
  "Legacy Doma connection-test route must be removed");
const docs = await read("docs.html");
const agents = await read("agents.md");
const llms = await read("llms.txt");
const openapi = await read("openapi.json");
for (const [name, content] of [["docs", docs], ["agents", agents], ["llms", llms], ["OpenAPI", openapi]]) {
  assert.doesNotMatch(content, /doma-status|Check Doma Subgraph connection|connection test/i,
    name + " must not advertise the removed public website connection test");
}

console.log("DomainScope design refresh checks passed.");
