import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [openapiText, robots, sitemap, css, app, dnsApi, httpsApi, leaderboardApi, docs, knowledge, llms, agents, mcp, packageText] = await Promise.all([
  read("openapi.json"), read("robots.txt"), read("sitemap.xml"), read("assets/styles.css"),
  read("assets/app.js"), read("api/dns-lookup.js"), read("api/domain-https.js"),
  read("api/doma-leaderboard.js"), read("docs.html"), read("knowledge.html"), read("llms.txt"), read("agents.md"),
  read("api/mcp.ts"), read("package.json")
]);
const openapi = JSON.parse(openapiText);
const packageJson = JSON.parse(packageText);

assert.equal(openapi.openapi, "3.1.0", "OpenAPI version must be 3.1.0");
assert.ok(openapi.paths["/api/dns-lookup"], "DNS endpoint must be documented");
assert.ok(openapi.paths["/api/domain-https"], "HTTPS endpoint must be documented");
assert.equal(openapi["x-mcp-server"]?.url, "https://www.domainscopelab.xyz/api/mcp", "OpenAPI must advertise the MCP endpoint");
assert.ok(packageJson.dependencies["mcp-handler"], "MCP handler dependency must be installed");
assert.ok(packageJson.dependencies["@modelcontextprotocol/server"], "MCP server SDK dependency must be installed");
assert.ok(packageJson.dependencies.zod, "Zod schema dependency must be installed");
assert.match(robots, /Disallow:\s*\/api\//, "API routes should not be indexed");
assert.match(robots, /Allow:\s*\/api\/mcp/, "MCP endpoint must be explicitly discoverable");
assert.match(robots, /Sitemap:\s*https:\/\//, "robots.txt must publish the sitemap");
assert.match(sitemap, /<urlset[\s\S]*<\/urlset>/, "sitemap must have a urlset");
assert.ok(css.trimStart().startsWith("@import"), "Google Fonts import must precede CSS rules");
assert.match(app, /^\/\* Re-runnable page bootstrap[\s\S]*?\(\(\) => \{/, "Shared app bootstrap must be scoped so it can safely run after internal navigation");
assert.match(app, /window\.__domainScopePersistentNavigation/, "Persistent navigation must be initialized once");
assert.match(app, /window\.__domainScopeMiniRadio/, "Radio player must be initialized once and preserved across navigation");
assert.match(app, /fetch\('\/api\/dns-lookup\?domain=/, "Browser DNS tool must use the same-origin API");
assert.doesNotMatch(app, /https:\/\/dns\.google\/resolve/, "Browser must not call the DNS resolver directly");
assert.match(dnsApi, /Google Public DNS-over-HTTPS/, "DNS API must identify its source");
assert.match(dnsApi, /AbortController/, "DNS API must have a request timeout");
assert.match(httpsApi, /node:dns\/promises/, "HTTPS checker must validate DNS resolution");
assert.match(httpsApi, /lookup:\s*\(/, "HTTPS checker must pin the validated address");
assert.doesNotMatch(httpsApi, /redirect:\s*["']follow["']/, "HTTPS checker must not follow redirects");
assert.match(leaderboardApi, /enforceRateLimit/, "Doma leaderboard endpoint must be rate limited");
assert.match(leaderboardApi, /AbortController/, "Doma leaderboard endpoint must have an upstream timeout");
assert.match(leaderboardApi, /eip155:/, "Doma leaderboard endpoint must validate EVM CAIP-10 addresses");
assert.match(docs, /\/api\/dns-lookup/, "Human docs must describe DNS API");
assert.match(docs, /\/api\/mcp/, "Human docs must describe MCP transport");
assert.match(llms, /\/api\/dns-lookup/, "llms.txt must describe DNS API");
assert.match(llms, /\/api\/mcp/, "llms.txt must advertise MCP");
assert.match(agents, /\/api\/dns-lookup/, "agents.md must describe DNS API");
assert.match(agents, /\/api\/mcp/, "agents.md must advertise MCP");
assert.match(knowledge, /Doma & DNS Knowledge: Tokenized Domains — DomainScope/, "Knowledge page must use the current title");
assert.match(mcp, /doma_search_domains/, "MCP server must expose Doma domain search");
assert.match(mcp, /dns_lookup/, "MCP server must expose DNS lookup");
assert.match(mcp, /tld_registry_search/, "MCP server must expose TLD search");
assert.doesNotMatch(mcp, /process\.env/, "MCP entrypoint must not read environment secrets directly");
console.log("DomainScope smoke checks passed.");
