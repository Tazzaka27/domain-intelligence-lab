import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { loadTldPages, renderTldDetail, renderTldIndex } from "../lib/tld-pages.js";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const data = await loadTldPages();
const com = data.domains.find(item => item.name === "com");
assert.ok(com, "IANA active .com record must exist");
const indexHtml = renderTldIndex(data);
const detailHtml = renderTldDetail(com, data, {
  price: { registration: "10.00", renewal: "11.00", transfer: "9.00" },
  providerName: "Porkbun"
});
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    if (pathname === "/tld/" || pathname === "/tld") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(indexHtml);
      return;
    }
    if (pathname === "/tld/com") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(detailHtml);
      return;
    }
    const file = resolve(root, "." + pathname);
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

await new Promise(resolveListen => server.listen(4174, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [{ width: 320, height: 780 }, { width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4174/tld/", { waitUntil: "load" });
    await page.locator(".tld-card[data-tld-name]").first().waitFor();
    const indexMetrics = await page.evaluate(() => ({
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      cards: document.querySelectorAll(".tld-card[data-tld-name]").length,
      alphaLinks: document.querySelectorAll(".tld-directory-alpha a").length
    }));
    assert.ok(indexMetrics.scrollWidth <= indexMetrics.width, "TLD index must not overflow at " + viewport.width + "px");
    assert.equal(indexMetrics.cards, data.domains.length, "Every active IANA TLD must be present as a crawlable link");
    assert.ok(indexMetrics.alphaLinks > 0, "A-Z navigation must be rendered");

    const countryCodeCount = data.domains.filter(item => item.type === "country-code").length;
    await page.locator("#tld-directory-type").selectOption("country-code");
    await page.waitForFunction(expected => document.querySelectorAll(".tld-card[data-tld-name]:not([hidden])").length === expected, countryCodeCount);
    await page.locator("#tld-directory-type").selectOption("all");
    const managerMatches = data.domains.filter(item => item.manager.organization.toLowerCase().includes("pandi")).length;
    await page.locator("#tld-directory-search").fill("pandi");
    await page.waitForFunction(expected => document.querySelectorAll(".tld-card[data-tld-name]:not([hidden])").length === expected, managerMatches);
    assert.ok(await page.locator('.tld-card[data-tld-name="id"]').isVisible(), "Registry-manager search must expose .id");

    const detail = await context.newPage();
    await detail.goto("http://127.0.0.1:4174/tld/com", { waitUntil: "load" });
    const detailMetrics = await detail.evaluate(() => ({ width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    assert.ok(detailMetrics.scrollWidth <= detailMetrics.width, "TLD detail must not overflow at " + viewport.width + "px");
    await detail.getByRole("heading", { name: ".com TLD" }).waitFor();
    await detail.locator("[data-copy]").first().click();
    await detail.waitForFunction(() => document.querySelector("[data-copy]")?.textContent === "Copied");
    await context.close();
  }
  console.log("TLD responsive browser smoke passed at 320px, 390px and 1280px: no horizontal overflow, all " + data.domains.length + " server-rendered links, type/manager filters, detail layout and clipboard control.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
