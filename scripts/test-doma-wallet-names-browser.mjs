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
await new Promise(resolveListen => server.listen(4187, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const wallet = "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3";
  let pageCalls = [];
  await page.route("**/api/**", async route => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Mock unavailable" })
  }));
  await page.route("**/api/doma-wallet-names?*", async route => {
    const url = new URL(route.request().url());
    const skip = Number(url.searchParams.get("skip") || 0);
    pageCalls.push(skip);
    const items = skip === 0 ? [
      { name: "alpha.doma", expiresAt: "2027-08-01T00:00:00.000Z", claimedBy: "eip155:97477:" + wallet.toLowerCase(), isFractionalized: false, activeOffersCount: 0 },
      { name: "beta.doma", expiresAt: "2020-01-01T00:00:00.000Z", claimedBy: "eip155:97477:0x0000000000000000000000000000000000000001", isFractionalized: true, activeOffersCount: 2 }
    ] : [{ name: "gamma.doma", expiresAt: null, claimedBy: "eip155:97477:" + wallet.toLowerCase() }];
    await route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        ok: true, status: "indexed", source: "Doma Mainnet Subgraph", checkedAt: "2027-01-02T00:00:00.000Z",
        items, page: { totalCount: 12, pageSize: 10, currentPage: skip ? 2 : 1, totalPages: 2, hasPreviousPage: skip > 0, hasNextPage: skip === 0 },
        methodology: "Indexed owner filter only; not a live contract proof."
      })
    });
  });
  await page.goto("http://127.0.0.1:4187/doma.html", { waitUntil: "load" });
  await page.locator("#doma-wallet-input").fill(wallet);
  await page.locator("#wallet-domain-tools").evaluate(node => { node.hidden = false; });
  await page.locator("#doma-owned-names-submit").click();
  await page.getByText("alpha.doma", { exact: true }).waitFor();
  assert.match(await page.locator("#doma-owned-names-result").innerText(), /beta\.doma/);
  assert.match(await page.locator("#doma-owned-names-result").innerText(), /past timestamp; grace\/release state unverified/);
  assert.match(await page.locator("#doma-owned-names-result").innerText(), /Claiming wallet \(CAIP-10\)/);
  assert.doesNotMatch(await page.locator("#doma-owned-names-result").innerText(), /owner mismatch|differs from the requested wallet/i);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("gamma.doma", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Previous" }).click();
  await page.getByText("alpha.doma", { exact: true }).waitFor();
  assert.deepEqual(pageCalls, [0, 10, 0]);
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(widths.document <= widths.viewport, "Doma owned-names panel must fit 390px.");
  console.log("Doma wallet-owned names UI, pagination and expiry caveat tests passed at 390px.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}