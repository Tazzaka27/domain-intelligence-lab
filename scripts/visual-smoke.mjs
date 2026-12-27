import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const file = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { "content-type": mime[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    res.end("<!doctype html><title>Not found</title><h1>Not found</h1>");
  }
});

await new Promise(resolveListen => server.listen(4173, "127.0.0.1", resolveListen));
const browser = await chromium.launch({ headless: true });
const failures = [];

async function checkPage(page, label) {
  const metrics = await page.evaluate(() => ({
    width: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    header: Boolean(document.querySelector(".site-header")),
    nav: Boolean(document.querySelector(".main-nav")),
    footerNav: Boolean(document.querySelector(".ds-footer-links"))
  }));
  assert.ok(metrics.header && metrics.nav && metrics.footerNav, label + " must render static shared header/footer");
  assert.ok(metrics.scrollWidth <= metrics.width, label + " must not overflow horizontally");
}

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto("http://127.0.0.1:4173/", { waitUntil: "load" });
    await page.waitForTimeout(150);
    await checkPage(page, "Homepage at " + viewport.width + "px");

    const menu = page.locator(".ds-mobile-menu-button");
    if (viewport.width <= 760) {
      await menu.waitFor({ state: "visible" });
      await menu.click();
      await page.locator(".main-nav").waitFor({ state: "visible" });
    } else {
      await menu.waitFor({ state: "hidden" });
      await page.locator(".main-nav").waitFor({ state: "visible" });
    }

    await page.getByRole("link", { name: "Domain Intelligence", exact: true }).click();
    await page.waitForURL("**/domain-report.html");
    await page.waitForTimeout(100);
    await checkPage(page, "Domain Intelligence at " + viewport.width + "px");

    const report = await page.evaluate(() => {
      const submit = document.querySelector("#report-submit");
      const form = document.querySelector(".report-form");
      const grid = document.querySelector(".report-grid");
      const actions = document.querySelector(".report-actions");
      document.querySelector("#report-results").classList.remove("report-hidden");
      const buttons = [...actions.querySelectorAll("button")].map(button => {
        const r = button.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
      });
      return {
        formDisplay: getComputedStyle(form).display,
        gridDisplay: getComputedStyle(grid).display,
        gridColumns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        submitBackground: getComputedStyle(submit).backgroundColor,
        actionsDisplay: getComputedStyle(actions).display,
        buttons,
        width: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth
      };
    });
    assert.equal(report.formDisplay, "flex", "Domain Intelligence form must use its page-specific CSS");
    assert.equal(report.gridDisplay, "grid", "Domain Intelligence evidence cards must use CSS grid after navigation");
    assert.equal(report.submitBackground, "rgb(91, 214, 197)", "Generate report button must retain the turquoise style");
    assert.ok(report.scrollWidth <= report.width, "Domain Intelligence must not overflow horizontally");
    if (viewport.width <= 600) {
      assert.equal(report.gridColumns, 1, "Report cards must stack to one column on mobile");
      assert.equal(report.actionsDisplay, "grid", "Report action buttons must stack on mobile");
    } else {
      assert.equal(report.gridColumns, 3, "Report cards must use three columns on desktop");
      assert.equal(report.actionsDisplay, "flex", "Report actions must remain inline on desktop");
    }
    for (let i = 0; i < report.buttons.length; i++) {
      for (let j = i + 1; j < report.buttons.length; j++) {
        const a = report.buttons[i], b = report.buttons[j];
        const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        assert.equal(overlap, false, "Domain Passport action buttons must not overlap");
      }
    }
    await page.close();
  }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const path of ["/agent-hub.html", "/privacy.html", "/rdap.html", "/security.html", "/streak.html"]) {
    await mobile.goto("http://127.0.0.1:4173" + path, { waitUntil: "load" });
    await mobile.locator(".ds-mobile-menu-button").waitFor({ state: "visible" });
    await mobile.locator(".ds-mobile-menu-button").click();
    await mobile.locator(".main-nav").waitFor({ state: "visible" });
    await checkPage(mobile, path);
  }
  await mobile.close();
  process.stdout.write("Responsive browser checks passed at 390px and 1280px.\n");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
