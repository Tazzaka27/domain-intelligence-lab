import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import agentPages from "../api/agent-pages.js";

const originalFetch = globalThis.fetch;

async function requestPage(page, method = "GET") {
  const response = {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; return this; },
    end(body = "") { this.body = body; return this; }
  };
  await agentPages({
    method,
    query: { page },
    headers: {},
    socket: { remoteAddress: "127.0.0.1" }
  }, response);
  return response;
}

const sitemap = await readFile(new URL("../sitemap.xml", import.meta.url), "utf8");
const llms = await readFile(new URL("../llms.txt", import.meta.url), "utf8");
const agentSource = await readFile(new URL("../api/agent-pages.js", import.meta.url), "utf8");
const shellSource = await readFile(new URL("../assets/site-shell.js", import.meta.url), "utf8");
const activitySource = await readFile(new URL("../assets/activity.js", import.meta.url), "utf8");
const analyticsSource = await readFile(new URL("../assets/analytics.js", import.meta.url), "utf8");
const privacySource = await readFile(new URL("../privacy.html", import.meta.url), "utf8");

for (const [path, label] of [
  ["index.html", "homepage"], ["doma.html", "Wallet Explorer"], ["rdap.html", "RDAP"],
  ["docs.html", "Docs"], ["about.html", "About"], ["agent-hub.html", "Agent Hub"],
  ["domain-report.html", "Domain Intelligence"], ["knowledge.html", "Knowledge"],
  ["network-pulse.html", "Network Pulse"], ["privacy.html", "Privacy"],
  ["security.html", "Security"], ["streak.html", "Streak"], ["tlds.html", "TLD Explorer"]
]) {
  const html = await readFile(new URL("../" + path, import.meta.url), "utf8");
  assert.ok(html.includes('/assets/site-shell.js'), label + " must load shared navigation.");
}
for (const href of ["/doma.html", "/domain-report.html", "/rdap.html", "/tlds.html",
  "/network-pulse.html", "/agent-hub.html", "/knowledge.html", "/docs.html"]) {
  assert.ok(shellSource.includes('"' + href + '"'), "Shared navigation missing " + href);
}
assert.match(analyticsSource, /safePageLocation\.search = ''/);
assert.match(analyticsSource, /page_location: safePageLocation\.toString\(\)/);
assert.match(analyticsSource, /page_referrer: safePageReferrer/);
assert.match(activitySource, /value\.timeZone \|\| getTimeZone\(\)/);
assert.match(activitySource, /dateKeyInZone\(new Date\(\), current\.timeZone\)/);
assert.match(activitySource, /shiftDayKey\(today, -1\)/);
assert.match(privacySource, /without URL query parameters or fragments/);
assert.match(await readFile(new URL("../assets/styles.css", import.meta.url), "utf8"), /\.streak-day\.is-today/);
for (const path of ["domain-research-guide.html", "doma-domain-index.html", "iana-tld-faq.html"]) {
  assert.ok(sitemap.includes(path), "Missing sitemap URL: " + path);
  assert.ok(llms.includes(path), "Missing llms.txt URL: " + path);
}

const guide = await requestPage("domain-guide");
assert.equal(guide.statusCode, 200);
assert.match(guide.headers["Content-Type"], /text\/html/);
assert.equal(guide.headers["Cache-Control"], "public, max-age=0, s-maxage=86400, must-revalidate");
assert.match(guide.body, /example\.com/);
assert.match(guide.body, /14 August 1995/);
assert.match(guide.body, /TLS 1\.3/);
assert.ok(guide.body.includes('src="/assets/analytics.js"'), "Agent guide must load GA4 measurement.");
assert.ok(guide.body.includes('src="/assets/site-shell.js"'), "Agent guide must load the shared responsive menu.");
assert.doesNotMatch(guide.body, /<script(?![^>]*\bsrc=)[^>]*>/i, "Agent guide must not add inline JavaScript.");

const originalDomaKey = process.env.DOMA_API_KEY;
delete process.env.DOMA_API_KEY;
const doma = await requestPage("doma-index");
if (originalDomaKey) process.env.DOMA_API_KEY = originalDomaKey;
assert.equal(doma.statusCode, 503);
assert.equal(doma.headers["Cache-Control"], "no-store");
assert.match(doma.body, /Doma domain index/);
assert.match(doma.body, /Live Doma data unavailable/);
assert.ok(doma.body.includes('src="/assets/analytics.js"'));
assert.ok(doma.body.includes('src="/assets/site-shell.js"'));
assert.doesNotMatch(doma.body, /<script(?![^>]*\bsrc=)[^>]*>/i);
assert.ok(agentSource.includes('class="table-scroll" role="region" aria-label="Doma domain index table"'));

// An IANA upstream failure must produce a non-cacheable 503, never a cached success page.
globalThis.fetch = async () => new Response("upstream unavailable", { status: 503 });
try {
  const unavailable = await requestPage("tld-faq");
  assert.equal(unavailable.statusCode, 503);
  assert.equal(unavailable.headers["Cache-Control"], "no-store");
  assert.equal(unavailable.headers["Retry-After"], "300");
  assert.match(unavailable.body, /IANA data unavailable/);
  assert.doesNotMatch(unavailable.body, /upstream unavailable/i);
} finally {
  globalThis.fetch = originalFetch;
}

// A configured Doma upstream outage must also become a safe, non-cacheable 503.
const originalDomaKeyForFailure = process.env.DOMA_API_KEY;
process.env.DOMA_API_KEY = "test-only-placeholder";
globalThis.fetch = async () => new Response(JSON.stringify({ errors: [{ message: "internal upstream detail" }] }), { status: 503 });
try {
  const unavailable = await requestPage("doma-index");
  assert.equal(unavailable.statusCode, 503);
  assert.equal(unavailable.headers["Cache-Control"], "no-store");
  assert.equal(unavailable.headers["Retry-After"], "300");
  assert.match(unavailable.body, /Live Doma data unavailable/);
  assert.doesNotMatch(unavailable.body, /internal upstream detail|test-only-placeholder/i);
} finally {
  globalThis.fetch = originalFetch;
  if (originalDomaKeyForFailure === undefined) delete process.env.DOMA_API_KEY;
  else process.env.DOMA_API_KEY = originalDomaKeyForFailure;
}

globalThis.fetch = async () => new Response(JSON.stringify({
  meta: { generated: "2026-12-29T00:00:00.000Z" },
  domains: [{
    name: "xyz", status: "active", type: "generic",
    manager: { organization: "XYZ.COM LLC <script>x</script>" },
    nameservers: ["a.example", "b.example"],
    ds_records: [{ key_tag: 1 }]
  }]
}), { status: 200, headers: { "content-type": "application/json" } });
try {
  const faq = await requestPage("tld-faq");
  assert.equal(faq.statusCode, 200);
  assert.equal(faq.headers["Cache-Control"], "public, max-age=0, s-maxage=21600, must-revalidate");
  assert.match(faq.body, /Top-level domain FAQ/);
  assert.match(faq.body, /XYZ\.COM LLC/);
  assert.match(faq.body, /\.xyz/);
  assert.ok(faq.body.includes('class="table-scroll" role="region" aria-label="IANA TLD FAQ data table"'));
  assert.ok(faq.body.includes('src="/assets/analytics.js"'));
  assert.ok(faq.body.includes('src="/assets/site-shell.js"'));
  assert.doesNotMatch(faq.body, /<script(?![^>]*\bsrc=)[^>]*>/i);
} finally {
  globalThis.fetch = originalFetch;
}

assert.equal((await requestPage("domain-guide", "HEAD")).statusCode, 200);
assert.equal((await requestPage("domain-guide", "POST")).statusCode, 405);
assert.equal((await requestPage("__proto__")).statusCode, 404);

console.log("Agent research pages: discovery links, server-rendered guide, Doma fallback and IANA FAQ passed.");
