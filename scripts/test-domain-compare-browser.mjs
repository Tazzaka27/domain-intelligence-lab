import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const file = resolve(root, "." + pathname);
    if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end("Forbidden");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404).end("Not found"); }
});
await new Promise(resolveListen => server.listen(4188, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let apiCalls = 0;
  await page.route("**/api/**", async route => {
    apiCalls += 1;
    const url = new URL(route.request().url());
    const domain = url.searchParams.get("domain");
    const a = domain === "example.com";
    let data;
    if (url.pathname === "/api/tld-registry") {
      data = a
        ? { ok: true, found: true, domain, record: { registrar: [{ name: "Registrar A" }], events: [{ action: "registration", date: "2000-01-01" }, { action: "expiration", date: "2030-01-01" }], nameservers: ["ns1.a.net"] } }
        : { ok: true, found: false, domain, note: "No matching object" };
    } else if (url.pathname === "/api/dns-lookup") {
      data = { ok: true, domain, records: a
        ? [{ type: "A", status: 0, answers: [{ data: "192.0.2.1" }] }, { type: "NS", status: 0, answers: [{ data: "ns1.a.net." }] }, { type: "DS", status: 0, answers: [{ data: "12345 13 2 ABCD" }] }]
        : [{ type: "AAAA", status: 0, answers: [{ data: "2001:db8::1" }] }, { type: "NS", status: 0, answers: [{ data: "ns1.b.net." }] }, { type: "DS", status: 0, answers: [] }] };
    } else if (url.pathname === "/api/domain-https" && url.searchParams.get("mode") === "tls") {
      data = a ? { ok: true, domain, tlsAvailable: true, certificate: { status: "trusted", hostnameMatched: true, chainTrusted: true, validity: "valid", validTo: "2030-01-01" } } : { ok: true, domain, tlsAvailable: false, note: "TLS certificate unavailable" };
    } else if (url.pathname === "/api/domain-https") {
      data = a ? { ok: true, domain, httpsReachable: true, httpStatus: 200 } : { ok: true, domain, httpsReachable: false, note: "Connection not confirmed" };
    } else {
      data = { ok: false, error: "Unmocked endpoint" };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
  });
  await page.goto("http://127.0.0.1:4188/compare.html", { waitUntil: "load" });
  await page.locator("#compare-domain-a").fill("bad domain");
  await page.locator("#compare-domain-b").fill("example.org");
  await page.locator("#compare-submit").click();
  assert.match(await page.locator("#compare-status").innerText(), /valid domain names/);
  assert.equal(apiCalls, 0, "Invalid input must not trigger network requests.");

  await page.locator("#compare-domain-a").fill("example.com");
  await page.locator("#compare-domain-b").fill("example.org");
  await page.locator("#compare-submit").click();
  await page.locator("#compare-results:not([hidden])").waitFor();
  const left = await page.locator("#compare-result-a").innerText();
  const right = await page.locator("#compare-result-b").innerText();
  assert.match(left, /Registrar A/);
  assert.match(left, /Reachable · HTTP 200/);
  assert.match(left, /trusted/);
  assert.match(right, /No matching object/);
  assert.match(right, /TLS certificate unavailable/);
  assert.equal(apiCalls, 8, "Each domain must be checked independently against four public sources.");
  assert.equal(await page.locator("#compare-result-a a").getAttribute("href"), "/domain-report.html?domain=example.com");
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(widths.document <= widths.viewport, "Comparison page must fit 390px.");
  console.log("Two-domain comparison browser tests passed at 390px.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}