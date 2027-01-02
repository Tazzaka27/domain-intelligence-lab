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
await new Promise(resolveListen => server.listen(4186, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    const now = "2027-01-02T00:00:00.000Z";
    let data;
    if (url.pathname === "/api/rdap-lookup") {
      data = { ok: true, found: true, domain: "example.com", source: "Mock RDAP", registrySuffix: "com", checkedAt: now,
        record: { nameservers: ["ns1.sedoparking.com", "ns2.sedoparking.com"], registrar: [], events: [], status: [] } };
    } else if (url.pathname === "/api/dns-lookup") {
      const dmarc = url.searchParams.get("domain")?.startsWith("_dmarc.");
      data = { ok: true, domain: "example.com", source: "Mock DNS", checkedAt: now, methodology: "Mock",
        records: dmarc ? [{ type: "TXT", status: 0, answers: [] }] : [
          { type: "NS", status: 0, answers: [{ data: "ns1.parkingcrew.net." }, { data: "ns2.parkingcrew.net." }] },
          { type: "CNAME", status: 0, answers: [{ data: "landing.bodis.com." }] },
          { type: "A", status: 0, answers: [{ data: "192.0.2.10" }] },
          { type: "MX", status: 0, answers: [] }, { type: "TXT", status: 0, answers: [] }, { type: "DS", status: 0, answers: [] }
        ] };
    } else if (url.pathname === "/api/domain-https") {
      data = { ok: true, httpsReachable: true, httpStatus: 200, checkedAt: now, note: "Mock HTTPS" };
    } else if (url.pathname === "/api/tls-inspect") {
      data = { ok: true, tlsAvailable: false, checkedAt: now, note: "Mock TLS unavailable" };
    } else if (url.pathname === "/api/tld-registry") {
      data = { ok: true, sourceUrl: "https://www.iana.org/domains/root/db", sourceGeneratedAt: now, retrievedAt: now,
        domains: [{ name: "com", type: "generic", status: "active", manager: "Verisign", lastUpdated: "2026-12-01", nameserverCount: 13 }] };
    } else if (url.pathname === "/api/market-pricing") {
      data = { ok: true, checkedAt: now, providers: [] };
    } else if (url.pathname === "/api/doma-names") {
      data = { ok: true, checkedAt: now, items: [], totalCount: 0 };
    } else if (url.pathname === "/api/domain-ecosystem") {
      data = { ok: true, source: "Mock ecosystem", checkedAt: now,
        ethereum: { status: "indexed", items: [], asOf: {} }, base: { status: "indexed", items: [], asOf: {} }, exact: null };
    } else {
      data = { ok: false, error: "Unmocked endpoint" };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
  });
  await page.goto("http://127.0.0.1:4186/domain-report.html", { waitUntil: "load" });
  await page.locator("#report-domain").fill("example.com");
  await page.locator("#report-submit").click();
  await page.locator("#report-results:not(.report-hidden)").waitFor();
  const signals = await page.locator("#domain-signals").innerText();
  assert.match(signals, /Nameserver mismatch/);
  assert.match(signals, /Potential parking indicator/);
  assert.match(signals, /ParkingCrew/);
  assert.match(signals, /Sedo/);
  assert.match(signals, /Bodis/);
  assert.match(signals, /not proof/i);
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(widths.document <= widths.viewport, "Domain Report signals card must fit 390px.");
  console.log("Domain Report nameserver mismatch and parking indicators browser test passed at 390px.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}