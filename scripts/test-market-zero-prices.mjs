import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { renderMarketDetail } from "../lib/market-pages.js";
import { chromium } from "playwright";

const zero = { registration: "0.00", renewal: 0, transfer: "0.00" };
const provider = { id: "porkbun", name: "Porkbun", sourceUrl: "https://api.porkbun.com/api/json/v3/pricing/get", checkedAt: "2027-01-02T08:00:00.000Z", prices: { zero, com: { registration: "11.08", renewal: "11.08", transfer: "11.08" } } };

// Server-rendered /market/{ext} must not call zero registration/renewal free,
// and hide transfer zero when registration and renewal are both zero.
const html = renderMarketDetail({ extension: "zero", price: zero, provider, extensions: ["com", "zero"] });
assert.match(html, /<span>Registration<\/span><strong>Not available/);
assert.match(html, /<span>Renewal<\/span><strong>Not available/);
assert.ok(html.includes("<span>Transfer</span><strong>Not available"));
assert.doesNotMatch(html, /<span>Registration<\/span><strong>\$0\.00/);
assert.doesNotMatch(html, /<span>Renewal<\/span><strong>\$0\.00/);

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
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("**/api/market-pricing", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, checkedAt: provider.checkedAt, extensions: ["com", "zero"], providers: [provider] })
  }));
  await page.route("**/api/market-insights*", route => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Mock Doma feed unavailable" })
  }));
  await page.route("**/api/rdap-lookup?*", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, found: true, checkedAt: provider.checkedAt, record: { registrar: [{ name: "Test Registrar" }], events: [], status: [], nameservers: [], secureDNS: { delegationSigned: false } } })
  }));
  const baseUrl = "http://127.0.0.1:" + server.address().port;
  await page.goto(baseUrl + "/market.html", { waitUntil: "load" });
  await page.locator("#market-extension-search").fill("zero");
  const extensionCard = page.locator("#market-extension-grid .market-extension-card").filter({ hasText: ".zero" });
  await extensionCard.waitFor();
  const extensionText = await extensionCard.innerText();
  assert.match(extensionText, /Not available/);
  assert.doesNotMatch(extensionText, /\$0\.00/);

  await page.locator("#market-name").fill("example");
  await page.locator("#market-search-form button[type=submit]").click();
  const resultCard = page.locator("#market-search-results .market-result-card").filter({ hasText: "example.zero" });
  await resultCard.waitFor();
  const suggestionText = await resultCard.innerText();
  assert.match(suggestionText, /Not available/);
  assert.doesNotMatch(suggestionText, /\$0\.00/);

  await resultCard.getByRole("button", { name: "Check RDAP" }).click();
  await page.locator(".market-offer-row").waitFor();
  const offerText = await page.locator(".market-offer-row").innerText();
  assert.match(offerText, /Register\s+Not available/);
  assert.match(offerText, /Renew\s+Not available/);
  assert.ok(offerText.includes("Transfer") && offerText.includes("Not available"));
  assert.equal(await page.locator(".market-offer-row").innerText().then(value => (value.match(/\$0\.00/g) || []).length), 0,
    "Zero transfer is hidden when registration and renewal are both zero.");
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(dimensions.document <= dimensions.viewport, "Market zero-price states must fit 390px.");
  console.log("Market zero registration/renewal handling passed in SSR and browser UI at 390px.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
