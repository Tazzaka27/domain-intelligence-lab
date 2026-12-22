import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [openapiText, robots, sitemap, css, app, dnsApi, httpsApi, docs, knowledge, llms, agents] = await Promise.all([
  read("openapi.json"), read("robots.txt"), read("sitemap.xml"), read("assets/styles.css"),
  read("assets/app.js"), read("api/dns-lookup.js"), read("api/domain-https.js"),
  read("docs.html"), read("knowledge.html"), read("llms.txt"), read("agents.md")
]);
const openapi = JSON.parse(openapiText);
assert.equal(openapi.openapi, "3.1.0", "OpenAPI version must be 3.1.0");
assert.ok(openapi.paths["/api/dns-lookup"], "DNS endpoint must be documented");
assert.ok(openapi.paths["/api/domain-https"], "HTTPS endpoint must be documented");
assert.match(robots, /Disallow:\s*\/api\//, "API routes should not be indexed");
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
assert.match(docs, /\/api\/dns-lookup/, "Human docs must describe DNS API");
assert.match(llms, /\/api\/dns-lookup/, "llms.txt must describe DNS API");
assert.match(agents, /\/api\/dns-lookup/, "agents.md must describe DNS API");
assert.match(knowledge, /Knowledge — DomainScope/, "Knowledge page must use the correct brand title");
console.log("DomainScope smoke checks passed.");
