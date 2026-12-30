import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [home, packageJson, keyFile, submitter, sitemap] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../package.json", import.meta.url), "utf8"),
  readFile(new URL("../7bbde20ebfe2a8f1387abd0880dd7440.txt", import.meta.url), "utf8"),
  readFile(new URL("./submit-indexnow.mjs", import.meta.url), "utf8"),
  readFile(new URL("../sitemap.xml", import.meta.url), "utf8")
]);

const key = keyFile.trim();
assert.match(key, /^[A-Za-z0-9-]{8,128}$/);
assert.match(home, /href=["']\/domain-research-guide\.html["']/);
assert.match(home, /Domain research guide/i);
assert.match(packageJson, /"indexnow:submit": "node scripts\/submit-indexnow\.mjs"/);
assert.match(submitter, /https:\/\/api\.indexnow\.org\/indexnow/);
assert.match(submitter, /www\.domainscopelab\.xyz/);
assert.match(submitter, /keyLocation/);
assert.match(submitter, /startsWith\("\/api\/"\)/);
assert.match(submitter, /--sitemap/);
assert.match(submitter, /MAX_URLS = 10_000/);
assert.match(submitter, /exact changed URLs/i);

const sitemapUrls = [...sitemap.matchAll(/<loc>\s*([\s\S]*?)\s*<\/loc>/gi)].map((match) => match[1].trim());
assert.ok(sitemapUrls.length > 0, "sitemap must contain URLs");
assert.ok(sitemapUrls.every((url) => new URL(url).hostname === "www.domainscopelab.xyz"));
assert.equal(sitemapUrls.length, 58, "sitemap should include the existing URLs, 40 TLD detail pages and Domain Market");
assert.ok(sitemapUrls.includes("https://www.domainscopelab.xyz/tld/"));
assert.ok(sitemapUrls.includes("https://www.domainscopelab.xyz/tld/id"));
assert.ok(sitemapUrls.includes("https://www.domainscopelab.xyz/tld/club"));
assert.ok(sitemapUrls.includes("https://www.domainscopelab.xyz/market.html"));
assert.ok(sitemapUrls.includes("https://www.domainscopelab.xyz/domain-tools.html"));

console.log(`IndexNow key, ${sitemapUrls.length} sitemap URLs, safe URL validation, submission modes and homepage guide link passed.`);
