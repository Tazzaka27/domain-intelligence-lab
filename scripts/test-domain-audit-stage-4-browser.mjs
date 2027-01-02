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
await new Promise(resolveListen => server.listen(4184, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("**/api/tld-registry", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      ok: true,
      sourceGeneratedAt: "2027-01-01",
      retrievedAt: "2027-01-02T00:00:00.000Z",
      domains: [
        { name: "bid", type: "generic", status: "active", manager: "BID Registry" },
        { name: "id", type: "country-code", status: "active", manager: "PANDI" },
        { name: "id.com", type: "generic", status: "active", manager: "Example Registry" },
        { name: "com", type: "generic", status: "active", manager: "Verisign" }
      ]
    })
  }));
  await page.goto("http://127.0.0.1:4184/tlds.html", { waitUntil: "load" });
  await page.locator("#tld-search").fill("id");
  await page.locator("#tld-results .tld-card").first().waitFor();
  const names = await page.locator("#tld-results .tld-card-name").allTextContents();
  assert.equal(names[0].trim(), ".id", "Exact .id result must rank first.");
  assert.ok(names.includes(".bid"), "Relevant substring matches must remain visible after the exact result.");
  assert.ok(names.includes(".id.com"), "Other matching extensions must not be discarded.");
  await page.locator("#tld-sort").selectOption("manager");
  const managerSortedNames = await page.locator("#tld-results .tld-card-name").allTextContents();
  assert.equal(managerSortedNames[0].trim(), ".id", "Exact result must stay first under alternate sorting.");
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(widths.document <= widths.viewport, "TLD Explorer must not overflow at 390px.");
  await page.goto("http://127.0.0.1:4184/404.html", { waitUntil: "load" });
  assert.equal(await page.locator(".not-found-panel").count(), 1, "Custom 404 page must render the branded recovery panel.");
  assert.equal(await page.locator(".site-header").count(), 1, "Custom 404 page must preserve site navigation.");
  await page.route("**/api/dns-lookup?*", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      ok: true, domain: "example.com", source: "Mock public resolver", checkedAt: "2027-01-02T00:00:00.000Z",
      records: [{ type: "A", status: 2, rcodeName: "SERVFAIL", resolution: { state: "servfail", reason: "SERVFAIL" }, answers: [] }],
      summary: { recordTypesChecked: 1, recordTypesWithAnswers: 0, answerCount: 0 },
      methodology: "SERVFAIL is inconclusive."
    })
  }));
  await page.setContent('<form id="dns-form"><input id="domain"><button type="submit">Check DNS</button></form><div id="result"></div>');
  await page.addScriptTag({ path: resolve(root, "assets/app.js") });
  await page.locator("#domain").fill("example.com");
  await page.locator("#dns-form").evaluate(form => form.requestSubmit());
  await page.getByText(/Could not be determined \(SERVFAIL\)/).waitFor();
  assert.equal(await page.getByText("No answer returned (NOERROR / NODATA) for this record type.").count(), 0,
    "SERVFAIL must never be rendered as conclusive no-answer/NODATA.");  console.log("Stage 4 browser checks passed: exact TLD ranking, 390px layout, SERVFAIL messaging and branded 404 page.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}