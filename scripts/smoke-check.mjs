import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [openapiText, robots, sitemap, css, app, dnsApi, dnsName, httpsApi, tlsApi, leaderboardApi, docs, knowledge, llms, agents, mcp, packageText, privacy, rdapPage, rdapScript, vercelText, siteShell] = await Promise.all([
  read("openapi.json"), read("robots.txt"), read("sitemap.xml"), read("assets/styles.css"),
  read("assets/app.js"), read("api/dns-lookup.js"), read("lib/dns-name.js"), read("api/domain-https.js"), read("lib/tls-inspect.js"),
  read("api/doma-leaderboard.js"), read("docs.html"), read("knowledge.html"), read("llms.txt"), read("agents.md"),
  read("api/mcp.ts"), read("package.json"), read("privacy.html"), read("rdap.html"), read("assets/rdap.js"), read("vercel.json"), read("assets/site-shell.js")
]);
const openapi = JSON.parse(openapiText);
const packageJson = JSON.parse(packageText);
const vercelConfig = JSON.parse(vercelText);
const reportPage = await read("domain-report.html");
const marketPage = await read("market.html");
const networkPulseSourceForErrorHandling = await read("assets/network-pulse.js");
const tldScript = await read("assets/tlds.js");

assert.equal(openapi.openapi, "3.1.0", "OpenAPI version must be 3.1.0");
assert.equal(openapi.info.version, "1.3.1", "OpenAPI version must match the published API contract");
assert.ok(openapi.paths["/api/market-pricing"], "Domain Market Review pricing endpoint must be documented");
assert.ok(openapi.paths["/api/market-insights"], "Domain Market Review insights endpoint must be documented");
assert.ok(openapi.paths["/market.html"], "Domain Market Review static page must be documented");
assert.ok(openapi.paths["/market/{tld}"], "Domain Market Review TLD detail route must be documented");
assert.ok(openapi.paths["/api/doma-names"].get.parameters.some(parameter => parameter.name === "q"), "Doma names q alias must be documented");
assert.ok(llms.includes("/market.html — Domain Market Review"), "llms.txt must describe Domain Market Review");
assert.ok(llms.includes("/api/market-pricing"), "llms.txt must advertise Market pricing API");
assert.ok(llms.includes("/api/market-insights"), "llms.txt must advertise Market insights API");
assert.match(marketPage, /<title>Domain Market Review \| DomainScope<\/title>/, "Market page must use the Domain Market Review title");
assert.match(marketPage, /<h1>Domain Market Review<\/h1>/, "Market page must expose a static Domain Market Review heading");
assert.match(marketPage, /<noscript>[\s\S]*market-insights[\s\S]*market-pricing/, "Market page must provide source links without JavaScript");
assert.ok(openapi.paths["/api/dns-lookup"], "DNS endpoint must be documented");
assert.ok(openapi.paths["/api/domain-https"], "HTTPS endpoint must be documented");
assert.ok(openapi.paths["/api/tls-inspect"], "TLS inspection endpoint must be documented");
assert.ok(openapi.paths["/api/rdap-lookup"], "RDAP endpoint must be documented");
assert.equal(openapi["x-mcp-server"]?.url, "https://www.domainscopelab.xyz/api/mcp", "OpenAPI must advertise the MCP endpoint");
assert.ok(packageJson.dependencies["mcp-handler"], "MCP handler dependency must be installed");
assert.ok(packageJson.dependencies["@modelcontextprotocol/server"], "MCP server SDK dependency must be installed");
assert.ok(packageJson.dependencies.zod, "Zod schema dependency must be installed");
assert.match(robots, /Disallow:\s*\/api\//, "API routes should not be indexed");
assert.match(robots, /Allow:\s*\/api\/mcp/, "MCP endpoint must be explicitly discoverable");
assert.match(robots, /Allow:\s*\/api\/market-pricing/, "Public Market pricing API must be crawlable");
assert.match(robots, /Allow:\s*\/api\/market-insights/, "Public Market insights API must be crawlable");
assert.match(robots, /Sitemap:\s*https:\/\//, "robots.txt must publish the sitemap");
assert.match(sitemap, /<urlset[\s\S]*<\/urlset>/, "sitemap must have a urlset");
assert.ok(vercelConfig.redirects.some(rule => rule.source === "/research.html" && rule.destination === "/domain-report.html" && rule.permanent === true), "Legacy DNS Research URL must permanently redirect to Domain Intelligence");
assert.ok(vercelConfig.redirects.some(rule => rule.source === "/market" && rule.destination === "/market.html" && rule.permanent === true), "Market root URL must permanently redirect to the discovery page");
assert.ok(vercelConfig.redirects.some(rule => rule.source === "/market/" && rule.destination === "/market.html" && rule.permanent === true), "Market slash URL must permanently redirect to the discovery page");
const globalHeaders = vercelConfig.headers.find(rule => rule.source === "/(.*)")?.headers || [];
for (const [key, value] of [["X-Content-Type-Options", "nosniff"], ["Referrer-Policy", "strict-origin-when-cross-origin"], ["X-Frame-Options", "DENY"]]) {
  assert.ok(globalHeaders.some(header => header.key === key && header.value === value), "Global security header missing or incorrect: " + key);
}
assert.match(sitemap, /https:\/\/www\.domainscopelab\.xyz\/privacy\.html/, "sitemap must include the privacy notice");
assert.match(sitemap, /https:\/\/www\.domainscopelab\.xyz\/security\.html/, "sitemap must include the security policy");
assert.match(sitemap, /https:\/\/www\.domainscopelab\.xyz\/rdap\.html/, "sitemap must include RDAP page");
assert.doesNotMatch(sitemap, /domain-passport-v1\.schema\.json/, "Sitemap must list pages, not the JSON schema asset");
assert.ok(css.trimStart().startsWith("@import"), "Google Fonts import must precede CSS rules");
assert.match(app, /^\/\* Shared page bootstrap[\s\S]*?\(\(\) => \{/, "Shared app bootstrap must initialize cleanly on full page loads");
assert.doesNotMatch(app, /__domainScopePersistentNavigation|__domainScopeMiniRadio|history\.pushState|popstate|ds-mini-radio|ds-radio-/, "Fragile client navigation and the retired radio player must stay removed");
assert.doesNotMatch(css, /ds-mini-radio|ds-radio-/, "Retired radio styles must stay removed");
assert.match(siteShell, /ds-mobile-menu-button/, "Shared site shell must provide the responsive menu");
assert.match(siteShell, /const links = \[/, "Shared shell must define the four primary navigation destinations");
assert.match(siteShell, /const footerLinks = \[/, "Secondary destinations must be collected in the footer");
assert.match(siteShell, /nav\.innerHTML = footerLinks\.map/, "Shared shell must render the secondary destinations in the footer");
for (const href of ["/market.html", "/domain-tools.html", "/doma.html", "/agent-hub.html"]) {
  assert.ok(siteShell.includes('"' + href + '"'), "Primary navigation missing " + href);
assert.ok(siteShell.includes('"/market.html", "Market Review"'), "Primary navigation must use the Domain Market Review label");
}
assert.match(app, /fetch\('\/api\/dns-lookup\?domain=/, "Browser DNS tool must use the same-origin API");
assert.match(app, /readApiJson\(response, .DNS lookup is temporarily unavailable/, "Homepage DNS errors must use a readable fallback and retry action");
assert.match(networkPulseSourceForErrorHandling, /Network Pulse is temporarily unavailable/, "Network Pulse must avoid raw HTML parsing errors");
assert.match(tldScript, /IANA registry data is temporarily unavailable/, "TLD Explorer must avoid raw HTML parsing errors and offer retry");
assert.doesNotMatch(app, /https:\/\/dns\.google\/resolve/, "Browser must not call the DNS resolver directly");
assert.match(dnsApi, /Google Public DNS-over-HTTPS/, "DNS API must identify its source");
assert.match(dnsApi, /isValidDnsQueryName/, "DNS API must validate service-label DNS query names");
assert.ok(dnsName.includes("_[a-z0-9]"), "DNS query-name validator must support leading underscore service labels");
assert.match(mcp, /DNS_QUERY_NAME/, "MCP DNS tool must accept service-label DNS query names");
assert.ok(docs.includes("_dmarc.example.com"), "Human docs must show DMARC DNS service-label lookup");
assert.match(dnsApi, /AbortController/, "DNS API must have a request timeout");
assert.match(httpsApi, /node:dns\/promises/, "HTTPS checker must validate DNS resolution");
assert.match(tlsApi, /isPublicIPv4/, "TLS inspection must reject non-public IPv4 addresses");
assert.match(tlsApi, /rejectUnauthorized:\s*false/, "TLS inspection must retrieve untrusted certificate metadata");
assert.match(tlsApi, /lookup:/, "TLS inspection must pin the selected public IPv4 address");
assert.match(httpsApi, /lookup:\s*\(/, "HTTPS checker must pin the validated address");
assert.doesNotMatch(httpsApi, /redirect:\s*["']follow["']/, "HTTPS checker must not follow redirects");
assert.match(leaderboardApi, /enforceRateLimit/, "Doma leaderboard endpoint must be rate limited");
assert.match(leaderboardApi, /AbortController/, "Doma leaderboard endpoint must have an upstream timeout");
assert.match(leaderboardApi, /eip155:/, "Doma leaderboard endpoint must validate EVM CAIP-10 addresses");
assert.match(docs, /\/api\/dns-lookup/, "Human docs must describe DNS API");
assert.match(docs, /\/api\/tls-inspect/, "Human docs must describe TLS inspection API");
assert.match(docs, /tls_certificate_inspect/, "Human docs must describe TLS MCP tool");
assert.match(docs, /\/api\/rdap-lookup/, "Human docs must describe RDAP API");
assert.match(docs, /rdap_domain_lookup/, "Human docs must describe RDAP MCP tool");
assert.match(docs, /\/api\/mcp/, "Human docs must describe MCP transport");
assert.match(docs, /\/api\/domain-ecosystem/, "Human docs must describe indexed Ethereum and Base API");
assert.match(docs, /domain_intelligence_report/, "Human docs must describe the Domain Passport MCP tool");
assert.match(docs, /Ethereum ENS and Base Basenames/, "Human docs must explain indexed cross-ecosystem coverage");
assert.match(llms, /\/api\/dns-lookup/, "llms.txt must describe DNS API");
assert.match(llms, /\/api\/mcp/, "llms.txt must advertise MCP");
assert.match(agents, /\/api\/dns-lookup/, "agents.md must describe DNS API");
assert.match(agents, /\/api\/mcp/, "agents.md must advertise MCP");
assert.match(llms, /\/privacy\.html/, "llms.txt must link to the privacy notice");
assert.match(agents, /\/security\.html/, "agents.md must link to the security policy");
assert.match(privacy, /RDAP bootstrap and authoritative registry services/, "Privacy notice must disclose RDAP upstream processing");
assert.match(rdapPage, /id="rdap-form"/, "RDAP page must expose its lookup form");
assert.match(rdapScript, /\/api\/rdap-lookup/, "RDAP page must call the public lookup path");
assert.ok(vercelConfig.rewrites.some(item => item.source === "/api/rdap-lookup" && item.destination === "/api/tld-registry?mode=rdap"), "RDAP route must reuse the registry function to stay within Vercel Hobby limits");
assert.ok(vercelConfig.rewrites.some(item => item.source === "/api/tls-inspect" && item.destination === "/api/domain-https?mode=tls"), "TLS route must reuse the HTTPS function to stay within Vercel Hobby limits");
assert.match(knowledge, /Doma & DNS Knowledge: Tokenized Domains — DomainScope/, "Knowledge page must use the current title");
assert.match(mcp, /doma_search_domains/, "MCP server must expose Doma domain search");
assert.match(mcp, /dns_lookup/, "MCP server must expose DNS lookup");
assert.match(mcp, /tld_registry_search/, "MCP server must expose TLD search");
assert.match(mcp, /rdap_domain_lookup/, "MCP server must expose RDAP lookup");
assert.match(mcp, /tls_certificate_inspect/, "MCP server must expose TLS certificate inspection");
assert.doesNotMatch(mcp, /process\.env/, "MCP entrypoint must not read environment secrets directly");

const [domainReportPage, domainReportScript, passportSchemaText, ecosystemApi, networkPulsePage, networkPulseScript] = await Promise.all([
  read("domain-report.html"), read("assets/domain-report.js"), read("schemas/domain-passport-v1.schema.json"), read("api/domain-ecosystem.js"),
  read("network-pulse.html"), read("assets/network-pulse.js")
]);
const passportSchema = JSON.parse(passportSchemaText);
assert.match(domainReportPage, /Domain Intelligence Report/, "Domain Report page must be present");
assert.match(domainReportPage, /passport-download/, "Domain Report must offer Domain Passport export");
assert.match(domainReportScript, /Google Public DNS-over-HTTPS|domain-intelligence-report/i, "Domain Report script must implement evidence aggregation");
assert.match(domainReportScript, /algamerz172@gmail.com/, "Domain Passport must include the public project contact");
assert.match(mcp, /domain_intelligence_report/, "MCP server must expose Domain Intelligence Report");
assert.doesNotMatch(mcp, /Ethereum and Base are not queried by this report/, "Domain Passport limitations must accurately describe indexed Ethereum and Base coverage");
assert.match(ecosystemApi, /ens-api\.goldsky\.com/, "Cross-ecosystem API must use the documented Goldsky ENS indexer");
assert.match(ecosystemApi, /namespace.*basenames|basenames/, "Cross-ecosystem API must query Base Basenames");
assert.match(domainReportScript, /api\/domain-ecosystem/, "Domain Passport must include indexed Ethereum and Base observations");
assert.match(domainReportScript, /api\/tls-inspect/, "Domain Passport must include TLS certificate observations");
assert.match(domainReportPage, /tls-value/, "Domain Report page must display TLS certificate status");
assert.ok(passportSchema.properties.observations.properties.tls, "Domain Passport schema must support optional TLS certificate observations");
assert.match(mcp, /tls: successful\(tls\)/, "MCP Domain Passport must include TLS certificate observations");
assert.equal(passportSchema.properties.schemaVersion.const, "1.0.0", "Domain Passport schema version must be stable");
assert.ok(passportSchema.properties.ecosystems.properties.ethereum, "Passport must explicitly describe Ethereum coverage");
assert.ok(passportSchema.properties.ecosystems.properties.base, "Passport must explicitly describe Base coverage");
assert.match(networkPulsePage, /Network Pulse/, "Network Pulse dashboard must be present");
assert.match(networkPulsePage, /assets\/network-pulse\.js/, "Network Pulse dashboard must load its client script");
assert.match(networkPulseScript, /api\/domain-ecosystem\?mode=network-pulse/, "Network Pulse dashboard must use the existing same-origin API route");
assert.match(ecosystemApi, /eth_chainId/, "Network Pulse must verify the identity of each RPC network");
assert.match(ecosystemApi, /controller\.abort\(\)/, "Network Pulse must abort outstanding RPC requests after a failed check");
assert.match(ecosystemApi, /payload\.jsonrpc !== "2\.0"/, "Network Pulse must validate JSON-RPC response envelopes");
assert.match(ecosystemApi, /isHexQuantity/, "Network Pulse must validate hexadecimal RPC quantities");
assert.match(ecosystemApi, /future block timestamp/, "Network Pulse must reject future-dated block metadata");
assert.match(mcp, /web3_network_pulse/, "MCP server must expose the read-only Network Pulse tool");


console.log("DomainScope smoke checks passed.");

const [domaGraphqlHelper, domaNamesApi, domaActivitiesApi, domaSchemaApi, domaWalletApi, domaWalletActivityApi] = await Promise.all([
  read("lib/doma-graphql.js"),
  read("api/doma-names.js"),
  read("api/doma-activities.js"),
  read("api/doma-schema.js"),
  read("api/doma-wallet.js"),
  read("api/doma-wallet-activity.js")
]);
assert.match(domaGraphqlHelper, /AbortController/, "Shared Doma GraphQL helper must abort timed-out requests");
assert.match(domaGraphqlHelper, /setTimeout/, "Shared Doma GraphQL helper must enforce a timeout");
assert.match(domaGraphqlHelper, /clearTimeout/, "Shared Doma GraphQL helper must clear its timeout");
for (const [name, source] of [
  ["Doma names", domaNamesApi],
  ["Doma activities", domaActivitiesApi],
  ["Doma schema", domaSchemaApi],
  ["Doma wallet", domaWalletApi],
  ["Doma wallet activity", domaWalletActivityApi]
]) {
  assert.match(source, /fetchDomaGraphQL/, name + " must use the shared timeout-protected GraphQL client");
}


const [agentHubPage, securityPage, streakPage, dnsReportScript, dnsLookupApiForIdn, ecosystemApiForIdn, tlsInspectorForIdn, mcpSourceForIdn] = await Promise.all([
  read("agent-hub.html"), read("security.html"), read("streak.html"),
  read("assets/domain-report.js"), read("api/dns-lookup.js"),
  read("api/domain-ecosystem.js"), read("lib/tls-inspect.js"), read("api/mcp.ts")
]);
for (const [name, page] of [
  ["Agent Hub", agentHubPage], ["Privacy", privacy],
  ["RDAP", rdapPage], ["Security", securityPage], ["Streak", streakPage]
]) {
  assert.match(page, /assets\/site-shell\.js/, name + " must load the shared mobile navigation shell");
}
assert.match(app, /new URL\(/, "Homepage DNS input must normalize pasted URLs to hostnames");
assert.match(dnsReportScript, /new URL\(/, "Domain Intelligence input must normalize pasted URLs to hostnames");
assert.match(reportPage, /\.report-form button[^}]*background:#5bd6c5/, "Domain Intelligence submit button must retain its turquoise style on full page loads");
assert.match(reportPage, /\.report-action\.secondary\{background:transparent/, "Domain Passport secondary actions must retain their transparent style");
assert.match(dnsName, /xn--\[a-z0-9-\]\{2,59\}/, "DNS query validator must accept IDN punycode TLDs");
assert.match(dnsLookupApiForIdn, /isValidDnsQueryName/, "DNS API must use the shared IDN-aware DNS query validator");
for (const [name, source] of [
  ["Domain ecosystem API", ecosystemApiForIdn], ["TLS inspector", tlsInspectorForIdn], ["MCP API", mcpSourceForIdn]
]) {
  assert.match(source, /xn--\[a-z0-9-\]\{2,59\}/, name + " must accept IDN punycode TLDs");
}
