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

await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const baseUrl = "http://127.0.0.1:" + server.address().port;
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
  for (const viewport of [{ width: 320, height: 780 }, { width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(baseUrl + "/", { waitUntil: "load" });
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

    await page.getByRole("link", { name: "Domain Tools", exact: true }).click();
    await page.waitForURL("**/domain-tools.html");
    await page.waitForTimeout(100);
    await checkPage(page, "Domain Tools at " + viewport.width + "px");
    await page.locator('a.market-extension-card[href="/domain-report.html"]').click();
    await page.waitForURL("**/domain-report.html");
    await page.waitForTimeout(100);
    await checkPage(page, "Domain Report at " + viewport.width + "px");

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

  for (const width of [320, 390]) {
    const mobile = await browser.newPage({ viewport: { width, height: 844 } });
    for (const path of ["/agent-hub.html", "/privacy.html", "/rdap.html", "/security.html", "/streak.html"]) {
      await mobile.goto(baseUrl + "" + path, { waitUntil: "load" });
      await mobile.locator(".ds-mobile-menu-button").waitFor({ state: "visible" });
      await mobile.locator(".ds-mobile-menu-button").click();
      await mobile.locator(".main-nav").waitFor({ state: "visible" });
      await checkPage(mobile, path + " at " + width + "px");
    }
    await mobile.close();
  }

  for (const viewport of [{ width: 320, height: 780 }, { width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const marketPage = await browser.newPage({ viewport });
    await marketPage.route("**/api/market-pricing", route => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        checkedAt: "2026-12-30T08:00:00.000Z",
        cacheTtlSeconds: 86400,
        unavailableProviders: 0,
        extensions: ["com", "dev", "org", "me", "id", "bid", "abogado", "aby", "ac", "net", "shop", "store", "online", "app"],
        providers: [{
          id: "porkbun", name: "Porkbun", sourceUrl: "https://api.porkbun.com/api/json/v3/pricing/get",
          currency: "USD", checkedAt: "2026-12-30T08:00:00.000Z",
          prices: {
            com: { registration: "11.08", renewal: "11.08", transfer: "11.08" },
            dev: { registration: "12.00", renewal: "16.00", transfer: "12.00" },
            org: { registration: "8.00", renewal: "10.00", transfer: "8.00" },
            me: { registration: "9.00", renewal: "18.00", transfer: "9.00" },
            id: { registration: "7.00", renewal: "8.00", transfer: "7.00" },
            bid: { registration: "4.00", renewal: "28.00", transfer: "4.00" },
            abogado: { registration: "26.00", renewal: "26.00", transfer: "26.00" },
            aby: { registration: "30.00", renewal: "30.00", transfer: "30.00" },
            ac: { registration: "26.00", renewal: "46.00", transfer: "26.00" },
            net: { registration: "12.00", renewal: "12.00", transfer: "12.00" },
            shop: { registration: "5.00", renewal: "20.00", transfer: "5.00" },
            store: { registration: "2.00", renewal: "50.00", transfer: "2.00" },
            online: { registration: "1.00", renewal: "40.00", transfer: "1.00" },
            app: { registration: "12.00", renewal: "12.00", transfer: "12.00" }
          }
        }]
      })
    }));
    let marketInsightsRequests = 0;
    let marketRegistryRequests = 0;
    await marketPage.route("**/api/tld-registry*", route => {
      marketRegistryRequests += 1;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, domains: [{ name: "com", status: "active" }] }) });
    });
    await marketPage.route("**/api/market-insights*", route => {
      marketInsightsRequests += 1;
      return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        source: "Mock Doma activity",
        checkedAt: "2026-12-30T08:00:00.000Z",
        windowDays: 7,
        sampleSize: 3,
        totalItems: 3,
        distinctNames: 2,
        trending: [
          { name: "nazis.xyz", eventCount: 99, lastActivity: "2026-12-30T07:59:00.000Z", activityTypes: { SALE: 99 } },
          { name: "synthetictokens.xyz", eventCount: 2, lastActivity: "2026-12-30T07:50:00.000Z", activityTypes: { SALE: 1, LISTING: 1 } },
          { name: "domainscope.eth", eventCount: 1, lastActivity: "2026-12-30T07:30:00.000Z", activityTypes: { TRANSFER: 1 } }
        ],
        recent: [
          { name: "nazis.xyz", type: "SALE", timestamp: "2026-12-30T07:59:00.000Z", priceUsd: 1, networkId: "eip155:97477" },
          { name: "domainscope.doma", type: "SALE", timestamp: "2026-12-30T07:50:00.000Z", priceUsd: 120, networkId: "eip155:97477" },
          { name: "domainscope.doma", type: "LISTING", timestamp: "2026-12-30T07:45:00.000Z" },
          { name: "domainscope.eth", type: "TRANSFER", timestamp: "2026-12-30T07:30:00.000Z" }
        ],
        insights: {
          topSuffix: { suffix: "doma", eventCount: 2 },
          topActivityType: { type: "SALE", eventCount: 1 },
          dailyActivity: [{ date: "2026-12-30", count: 3 }]
        },
        methodology: "Mocked seven-day activity ranking based on indexed events, not demand."
      })
      });
    });
    await marketPage.route("**/api/rdap-lookup?*", route => {
      const domain = new URL(route.request().url()).searchParams.get("domain");
      if (domain?.endsWith(".me")) {
        return route.fulfill({
          status: 400, contentType: "application/json",
          body: JSON.stringify({ ok: false, code: "NO_SERVICE", error: "IANA does not list an RDAP service for this extension." })
        });
      }
      const found = domain === "registered.example";
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify(found ? {
          ok: true, found: true, domain, source: "Mock IANA RDAP",
          registrySuffix: "example", checkedAt: "2026-12-30T08:01:00.000Z",
          record: {
            registrar: [{ name: "Example Registrar" }],
            events: [{ action: "registration", date: "2020-01-01T00:00:00.000Z" }],
            status: ["active"], nameservers: ["ns1.example.test"],
            secureDNS: { delegationSigned: true }
          }
        } : {
          ok: true, found: false, domain, source: "Mock IANA RDAP",
          registrySuffix: "com", checkedAt: "2026-12-30T08:01:00.000Z",
          note: "No matching RDAP object was returned. This does not guarantee registration availability."
        })
      });
    });
    await marketPage.goto(baseUrl + "/market.html", { waitUntil: "load" });
    await marketPage.getByText(".com", { exact: true }).waitFor();
    await marketPage.getByRole("heading", { name: "synthetictokens.xyz", exact: true }).waitFor();
    assert.equal(await marketPage.getByText("nazis.xyz", { exact: true }).count(), 0, "Restricted Doma names must not appear in public trending or activity UI.");
    await marketPage.getByText("Most active extension", { exact: true }).waitFor();
    await marketPage.getByText("Network eip155:97477", { exact: true }).waitFor();
    assert.equal(marketRegistryRequests, 0, "IANA registry reference must not overwrite live Doma activity metrics.");
    assert.equal(await marketPage.getByText("ENS / Base indexer", { exact: true }).count(), 0, "Market must not advertise an unconnected indexer.");
    await marketPage.locator(".market-trend-card").filter({ hasText: "synthetictokens.xyz" }).getByRole("button", { name: "Explore name" }).click();
    await marketPage.getByRole("heading", { name: "Domain matches for synthetictokens", exact: true }).waitFor();
    assert.equal(await marketPage.getByRole("heading", { name: /synthetictokens\.xyz\./ }).count(), 0,
      "Trending full domain must not append a duplicate extension");
    assert.ok(await marketPage.locator("#market-search-results .market-result-card").count() <= 12,
      "Market name search initially renders no more than 12 suggestions");
    assert.ok(await marketPage.getByRole("button", { name: /Lihat lagi/ }).count() === 1,
      "Additional extension suggestions must be available through Lihat lagi");
    await marketPage.getByRole("button", { name: /Lihat lagi/ }).click();
    assert.ok(await marketPage.locator("#market-search-results .market-result-card").count() > 12,
      "Lihat lagi must expand the remaining extension suggestions");
    assert.ok(await marketPage.locator(".market-renewal-warning").count() > 0,
      "Market name suggestions must flag higher renewal costs");
    await marketPage.locator("#market-name").fill("github");
    await marketPage.getByRole("button", { name: "Explore domains" }).click();
    await marketPage.getByText("github.com", { exact: true }).waitFor();
    assert.equal(await marketPage.locator("#market-search-results .market-result-card h3").first().textContent(), "github.com",
      "Curated suggestions must place .com before alphabetical leftovers");
    await marketPage.locator("#market-extension-search").fill("id");
    assert.equal(await marketPage.locator("#market-extension-grid .market-extension-card").first().textContent().then(value => value.trim().startsWith(".id")), true,
      "Exact .id extension search must rank .id before .bid");
    await marketPage.locator("#market-name").fill("kakakula");
    await marketPage.locator("#market-purpose").selectOption("personal");
    await marketPage.getByRole("button", { name: "Explore domains" }).click();
    const beforeNoService = await marketPage.locator("#market-search-results .market-result-card").count();
    const meCard = marketPage.locator("#market-search-results .market-result-card").filter({ hasText: "kakakula.me" });
    await meCard.getByRole("button", { name: "Check RDAP" }).click();
    await marketPage.getByText(/IANA does not list an RDAP service/).waitFor();
    assert.equal(await marketPage.locator("#market-search-results .market-result-card").count(), beforeNoService,
      "Unsupported RDAP must preserve the existing market suggestions");
    assert.equal(await meCard.getByRole("button", { name: "Check RDAP" }).count(), 0,
      "RDAP-unavailable extension button must be hidden after the unsupported response");
    await marketPage.locator("#market-extension-search").fill("");
    if (viewport.width > 760) {
      await marketPage.getByText("DOMA + PORKBUN LIVE", { exact: true }).waitFor();
      await marketPage.locator("#market-radar-refresh").click();
      await marketPage.waitForFunction(() => document.querySelector("#market-radar-state")?.textContent === "DOMA + PORKBUN LIVE");
      assert.ok(marketInsightsRequests >= 2, "Market Radar orb must refresh Doma activity.");
    } else {
      const radarRefresh = marketPage.locator("#market-radar-refresh");
      await radarRefresh.waitFor({ state: "visible" });
      await radarRefresh.click();
      await marketPage.waitForFunction(() => document.querySelector("#market-radar-state")?.textContent === "DOMA + PORKBUN LIVE");
      assert.ok(marketInsightsRequests >= 2, "Mobile Market Radar orb must refresh Doma activity.");
    }
    await checkPage(marketPage, "Domain Market at " + viewport.width + "px");
    const marketMenu = marketPage.locator(".ds-mobile-menu-button");
    if (viewport.width <= 760) {
      await marketMenu.waitFor({ state: "visible" });
      await marketMenu.click();
      await marketPage.locator(".main-nav").waitFor({ state: "visible" });
    } else {
      await marketMenu.waitFor({ state: "hidden" });
    }
    await marketPage.locator("#market-name").fill("domainscope");
    await marketPage.locator("#market-purpose").selectOption("business");
    await marketPage.getByRole("button", { name: "Explore domains" }).click();
    await marketPage.getByText("domainscope.com", { exact: true }).waitFor();
    await marketPage.locator("#market-search-results .market-result-card").filter({ hasText: "domainscope.com" }).getByRole("button", { name: "Check RDAP" }).click();
    await marketPage.getByText("No matching RDAP record returned", { exact: true }).waitFor();
    const rdapDetail = await marketPage.locator(".market-rdap-result > p").textContent();
    assert.equal((rdapDetail.match(/not proof of availability/gi) || []).length, 1, "RDAP warning must appear once, not repeat.");
    assert.ok(await marketPage.locator(".market-offer-panel").getByText("Standard .com price reference").count() === 1, "TLD catalog prices must be labeled as standard extension references.");
    const buyHref = await marketPage.locator(".market-registrar-directory .market-registrar-links a").first().getAttribute("href");
    assert.equal(buyHref, "https://porkbun.com/products/domains?search=domainscope.com");
    await marketPage.locator("#market-name").fill("registered.example");
    await marketPage.getByRole("button", { name: "Explore domains" }).click();
    await marketPage.getByText("This domain is already registered", { exact: true }).waitFor();
    await marketPage.getByText("Example Registrar", { exact: true }).waitFor();
    await marketPage.locator(".market-alternative-panel").waitFor();
    await marketPage.close();

    const toolsPage = await browser.newPage({ viewport });
    await toolsPage.goto(baseUrl + "/domain-tools.html", { waitUntil: "load" });
    await checkPage(toolsPage, "Domain Tools hub at " + viewport.width + "px");
    assert.ok(await toolsPage.locator('a[href="/domain-report.html"]').count() >= 1);
    await toolsPage.close();
  }

  const offlineMarket = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  let unexpectedRegistryFallback = 0;
  await offlineMarket.route("**/api/market-pricing", route => route.fulfill({
    status: 503, contentType: "application/json",
    body: JSON.stringify({ ok: false, errorCode: "PORKBUN_TIMEOUT", error: "Catalog temporarily unavailable." })
  }));
  await offlineMarket.route("**/api/market-insights*", route => route.fulfill({
    status: 503, contentType: "application/json",
    body: JSON.stringify({ ok: false, errorCode: "DOMA_TIMEOUT", error: "Doma temporarily unavailable." })
  }));
  await offlineMarket.route("**/api/tld-registry*", route => {
    unexpectedRegistryFallback += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, domains: [{ name: "com", status: "active" }] }) });
  });
  await offlineMarket.goto(baseUrl + "/market.html", { waitUntil: "load" });
  await offlineMarket.waitForFunction(() =>
    document.querySelector("#market-stat-events")?.textContent === "Offline" &&
    document.querySelector("#market-stat-price-count")?.textContent === "Offline"
  );
  assert.equal(await offlineMarket.locator("#market-stat-names").textContent(), "—", "IANA TLD counts must not be substituted for Doma active-name counts.");
  assert.equal(unexpectedRegistryFallback, 0, "Market must not call IANA as a fallback for Doma metrics.");
  assert.equal(await offlineMarket.getByText(/Doma temporarily unavailable/).count(), 1, "Doma outage must be visible without synthetic market data.");
  await offlineMarket.close();

  const reportPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await reportPage.route("**/api/dns-lookup?*", route => {
    const query = new URL(route.request().url()).searchParams;
    const isDmarc = query.get("domain")?.startsWith("_dmarc.");
    const records = isDmarc
      ? [{ type: "TXT", status: 3, authenticatedData: false, answers: [] }]
      : [
          { type: "A", status: 0, authenticatedData: false, answers: [{ data: "192.0.2.1" }] },
          { type: "AAAA", status: 0, authenticatedData: false, answers: [] },
          { type: "MX", status: 0, authenticatedData: false, answers: [{ data: "mail.example.test" }] },
          { type: "TXT", status: 2, authenticatedData: false, answers: [] },
          { type: "NS", status: 0, authenticatedData: false, answers: [] },
          { type: "DS", status: 0, authenticatedData: false, answers: [] }
        ];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, source: "Mock DNS", checkedAt: "2026-12-28T00:00:00.000Z", records }) });
  });
  await reportPage.route("**/api/domain-https?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, httpsReachable: true, httpStatus: 200, checkedAt: "2026-12-28T00:00:00.000Z", note: "Mock HTTPS response." }) }));
  await reportPage.route("**/api/rdap-lookup?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, found: false, domain: "doma.xyz", source: "Mock IANA RDAP", registrySuffix: "xyz", checkedAt: "2026-12-28T00:00:00.000Z", note: "No matching RDAP object was returned. This does not guarantee registration availability." }) }));
  await reportPage.route("**/api/market-pricing?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, checkedAt: "2026-12-28T00:00:00.000Z", providers: [{ id: "porkbun", name: "Porkbun", currency: "USD", checkedAt: "2026-12-28T00:00:00.000Z", prices: { xyz: { registration: "9.99", renewal: "10.99", transfer: "8.99" } } }] }) }));
  await reportPage.route("**/api/tls-inspect?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, tlsAvailable: true, checkedAt: "2026-12-28T00:00:00.000Z", protocol: "TLSv1.3", certificate: { status: "trusted", hostnameMatched: true, chainTrusted: true, validity: "valid", daysUntilExpiry: 100 } }) }));
  await reportPage.route("**/api/doma-names?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, source: "Mock Doma", checkedAt: "2026-12-28T00:00:00.000Z", totalCount: 2, exactMatchInPage: false, items: [{ name: "domacoin.xyz", matchType: "contains", quality: "no_obvious_flag", qualityFlags: [] }, { name: "coindoma.xyz", matchType: "contains", quality: "no_obvious_flag", qualityFlags: [] }] }) }));
  await reportPage.route("**/api/tld-registry?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, sourceUrl: "https://www.iana.org/domains/root/db", sourceGeneratedAt: "2026-12-28T00:00:00.000Z", retrievedAt: "2026-12-28T00:00:00.000Z", domains: [{ name: "xyz", type: "generic", status: "active", manager: "XYZ.COM LLC" }] }) }));
  await reportPage.route("**/api/domain-ecosystem?*", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, source: "Mock indexed source", checkedAt: "2026-12-28T00:00:00.000Z", ethereum: { status: "indexed", asOf: { "1": { block_number: 1 } }, items: [{ name: "$$$eth.ny$e.eth.app.ens.domains.branland.eth", namespace: "ens", status: "active", matchType: "contains", quality: "review", qualityFlags: ["special_characters", "deep_name"] }] }, base: { status: "indexed", asOf: { "8453": { block_number: 1 } }, items: [{ name: "doma.base.eth", namespace: "basenames", status: "active", matchType: "same_label", quality: "no_obvious_flag", qualityFlags: [] }] }, exact: null }) }));
  await reportPage.goto(baseUrl + "/domain-report.html?domain=doma.xyz", { waitUntil: "load" });
  assert.equal((await reportPage.locator("#report-status").textContent()).trim(), "Enter a domain to generate an evidence-backed report.", "A query parameter must prefill only; it must not trigger requests automatically.");
  await reportPage.locator("#report-submit").click();
  await reportPage.getByText("No exact name in this returned page.", { exact: false }).waitFor();
  await reportPage.getByText("No exact match on returned page", { exact: true }).waitFor();
  await reportPage.getByText("Inconclusive (Resolver error / inconclusive)", { exact: false }).waitFor();
  await reportPage.getByText("No DS answer returned (NOERROR)", { exact: false }).waitFor();
  await reportPage.getByText("Needs format review", { exact: true }).waitFor();
  await reportPage.getByText("No matching object", { exact: true }).waitFor();
  await reportPage.getByText("Registration $9.99", { exact: false }).waitFor();
  assert.equal(await reportPage.getByText("$$$eth.ny$e.eth.app.ens.domains.branland.eth").count(), 1, "Unusual indexed names should be visible with review flags, not silently removed.");
  assert.ok(await reportPage.locator("#doma-detail").textContent().then(value => value.includes("Similar-name results are not exact matches.")), "Doma search must clearly distinguish similar results from exact matches.");
  await reportPage.close();

  const walletPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const walletAddress = "0x1365e9C26d51daFbe4E442ae7d08BeA66DeF7ad3";
  const txHash = "0xb5ea0dfb29913799b3ee80e9631cc40c46f8e18cad155b75d98c4c3de7c6e331";
  const profilePayload = {
    ok: true,
    wallet: walletAddress,
    source: "Mock Doma Subgraph",
    checkedAt: "2026-12-28T00:00:00.000Z",
    indexedActivityCount: 1261,
    activityBreakdown: { defi: 99, marketplace: 1111, transfers: 4 },
    activityBreakdownDetails: {
      status: "complete", categorizedTotal: 1214, uncategorized: 47,
      overlap: "not_verified",
      note: "Categories may overlap; the remainder is arithmetic only."
    },
    chainScope: { requestedChainId: "eip155:97477", mayIncludeOtherChains: true, note: "Observed indexer behavior: other chains may appear; matching addresses do not prove common control." },
    rank: null,
    officialLevels: []
  };
  const activityPayload = {
    ok: true,
    source: "Mock Doma Subgraph",
    checkedAt: "2026-12-28T00:00:00.000Z",
    wallet: walletAddress,
    pagination: { totalCount: 4 },
    chainScope: { note: "Observed indexer behavior: other chains may appear; matching addresses do not prove common control." },
    activities: [
      {
        __typename: "UserMarketplaceListingActivity",
        id: "listing-1",
        originAddress: "eip155:8453:" + walletAddress,
        seller: walletAddress,
        buyer: walletAddress,
        payment: { price: "10742000000", currencySymbol: "USDC", decimals: 6, usdValue: null },
        txHash: txHash,
        domainscope: {
          kind: "listing", chainId: "eip155:8453", buyerConfirmed: false,
          eventLabel: "Listing (not a sale)", priceMeaning: "asking_price_not_sale",
          buyerSemantics: "Upstream buyer field is preserved; it is not evidence of a counterparty or sale on a listing.",
          price: { status: "unverified_semantics", amount: null }
        }
      },
      {
        __typename: "UserMarketplaceListingCancelledActivity",
        id: "cancel-1",
        originAddress: "eip155:8453:" + walletAddress,
        buyer: null,
        payment: null,
        txHash: null,
        domainscope: {
          kind: "listing_cancelled", chainId: "eip155:8453", buyerConfirmed: false,
          eventLabel: "Listing cancelled", priceMeaning: "withdrawn_ask_not_sale",
          buyerSemantics: "A cancelled listing is a withdrawn ask, not a completed sale.",
          price: null
        }
      },
      {
        __typename: "UserMarketplacePurchaseActivity",
        id: "purchase-1",
        originAddress: "eip155:97477:" + walletAddress,
        buyer: walletAddress,
        seller: "0x0000000000000000000000000000000000000001",
        payment: { price: "1000000", currencySymbol: "USDC", decimals: 6, usdValue: 1 },
        txHash: txHash,
        domainscope: {
          kind: "purchase", chainId: "eip155:97477", buyerConfirmed: true,
          eventLabel: "Completed purchase", priceMeaning: "completed_sale_price",
          buyerSemantics: "Buyer is confirmed only for a distinct purchase activity with a non-null buyer.",
          price: { status: "unverified_semantics", amount: null }
        }
      },
      {
        __typename: "FutureUnclassifiedActivity",
        id: "unknown-1",
        txHash: txHash,
        domainscope: {
          kind: "unknown", chainId: null, buyerConfirmed: false,
          eventLabel: "Unclassified activity", price: null
        }
      }
    ],
    volumeSummary: null
  };

  await walletPage.route("**/api/doma-wallet?*", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify(profilePayload)
  }));
  await walletPage.route("**/api/doma-wallet-activity?*", route => {
    const isSummary = new URL(route.request().url()).searchParams.get("summary") === "true";
    const payload = {
      ...activityPayload,
      volumeSummary: isSummary ? {
        scope: "all_indexed_activities", activityCount: 4,
        poolSwapCount: 0, poolSwapActivityVolumeUsd: 0,
        launchpadSwapCount: 0, launchpadSwapActivityVolumeUsd: 0,
        combinedActivityVolumeUsd: 0, walletTradingVolumeUsd: null,
        activityTypeCounts: { listing: 1, listing_cancelled: 1, purchase: 1, unknown: 1 },
        unknownTypenames: { FutureUnclassifiedActivity: 1 },
        unpricedSwapCount: 0, complete: true
      } : null
    };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  await walletPage.goto(baseUrl + "/doma.html", { waitUntil: "load" });
  await walletPage.locator("#doma-wallet-input").fill(walletAddress);
  await walletPage.locator("#doma-wallet-button").click();
  await walletPage.getByRole("heading", { name: "Listing (not a sale)" }).waitFor();
  await walletPage.getByRole("heading", { name: "Listing cancelled" }).waitFor();
  await walletPage.getByRole("heading", { name: "Completed purchase" }).waitFor();
  await walletPage.getByRole("heading", { name: "Unclassified activity" }).waitFor();
  await walletPage.getByText("Other / not categorized", { exact: true }).waitFor();
  await walletPage.getByText("47", { exact: true }).waitFor();
  await walletPage.locator(".activity-entry dd").filter({ hasText: "Price unavailable" }).first().waitFor();
  const listingBuyerRows = await walletPage.locator(".activity-entry").nth(0).locator("dt").allTextContents();
  const purchaseBuyerRows = await walletPage.locator(".activity-entry").nth(2).locator("dt").allTextContents();
  assert.equal(listingBuyerRows.includes("Buyer"), false, "Listing must not display an unconfirmed buyer.");
  assert.equal(purchaseBuyerRows.includes("Buyer"), true, "A distinct purchase may display a confirmed buyer.");
  assert.equal(await walletPage.locator(".activity-entry").nth(0).locator("a[href*='/tx/']").count(), 0,
    "A Base transaction must not be linked to the Doma explorer.");
  assert.equal(await walletPage.locator(".activity-entry").nth(2).locator("a[href*='/tx/']").count(), 1,
    "A Doma-chain transaction may link to the Doma explorer.");
  const walletMetrics = await walletPage.evaluate(() => ({
    width: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    activityCards: document.querySelectorAll(".activity-entry").length
  }));
  assert.equal(walletMetrics.activityCards, 4, "All mocked wallet activities must remain visible.");
  assert.ok(walletMetrics.scrollWidth <= walletMetrics.width, "Wallet Explorer must not overflow horizontally at 390px.");
  await walletPage.close();

  process.stdout.write("Responsive browser and wallet data-quality checks passed at 320px, 390px and 1280px.\n");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}

\n