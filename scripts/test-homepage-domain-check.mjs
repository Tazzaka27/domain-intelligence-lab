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
await new Promise(resolveListen => server.listen(4185, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async value => { window.__copiedPrompt = value; } }
    });
  });
  const page = await context.newPage();
  let apiCalls = 0;
  await page.route("**/api/**", async route => {
    apiCalls += 1;
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Test stub" }) });
  });

  await page.goto("http://127.0.0.1:4185/index.html", { waitUntil: "load" });
  const homeForm = page.locator("#home-domain-check");
  assert.equal(await homeForm.count(), 1, "Homepage must expose the domain check form.");
  await page.locator("#home-domain").fill("example.com");
  await page.locator("#home-domain-check button[type=submit]").click();
  await page.waitForURL(/domain-report\.html\?domain=example\.com&run=1/);
  await page.locator("#report-domain").waitFor();
  assert.equal(await page.locator("#report-domain").inputValue(), "example.com");
  await page.waitForFunction(() => document.querySelector("#report-status")?.textContent !== "Enter a domain to generate an evidence-backed report.");
  assert.ok(apiCalls > 0, "The explicit homepage submit must start the report lookup, not merely prefill the field.");

  await page.goto("http://127.0.0.1:4185/agent-hub.html", { waitUntil: "load" });
  const buttons = page.locator("[data-copy-agent-prompt]");
  assert.equal(await buttons.count(), 6, "Every practical Agent Hub prompt must have a copy button.");
  await buttons.first().click();
  await page.getByText("Copied", { exact: true }).waitFor();
  const copied = await page.evaluate(() => window.__copiedPrompt || "");
  assert.ok(copied.includes("domain_intelligence_report"), "Copy button must copy the prompt text, not the button label.");
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(widths.document <= widths.viewport, "Homepage and Agent Hub must fit 390px mobile width.");
  console.log("Homepage domain check and Agent Hub copy-prompt browser tests passed at 390px.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}