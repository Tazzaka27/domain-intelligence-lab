(() => {
  const form = document.getElementById("market-search-form");
  const input = document.getElementById("market-name");
  const purpose = document.getElementById("market-purpose");
  const grid = document.getElementById("market-extension-grid");
  const results = document.getElementById("market-search-results");
  const sourceStatus = document.getElementById("market-source-status");
  if (!form || !input || !purpose || !grid || !results) return;

  const recommendations = [
    { ext: "com", group: "business", label: "Business", text: "A familiar, general-purpose choice for a business, brand or project." },
    { ext: "co", group: "business", label: "Business", text: "A short extension often used by companies and product brands." },
    { ext: "shop", group: "business", label: "Business", text: "A descriptive option for an online shop or commerce project." },
    { ext: "store", group: "business", label: "Business", text: "A direct signal for a store, catalogue or online retail brand." },
    { ext: "org", group: "community", label: "Community", text: "Commonly used by organizations, communities and public-interest projects." },
    { ext: "net", group: "community", label: "Community", text: "A long-running general extension with roots in network services." },
    { ext: "dev", group: "technology", label: "Technology", text: "A developer-oriented extension; browsers require HTTPS for .dev sites." },
    { ext: "app", group: "technology", label: "Technology", text: "A clear fit for apps, software products and digital services." },
    { ext: "tech", group: "technology", label: "Technology", text: "A broad technology label for products, teams and services." },
    { ext: "ai", group: "technology", label: "Technology", text: "Often chosen by AI and technology projects; compare renewal cost carefully." },
    { ext: "io", group: "technology", label: "Technology", text: "Popular in technology communities; compare renewal price before choosing." },
    { ext: "me", group: "personal", label: "Personal", text: "A concise option for a personal site, portfolio or identity." },
    { ext: "xyz", group: "personal", label: "Personal", text: "A flexible, general-purpose option for experiments and new projects." },
    { ext: "online", group: "personal", label: "Personal", text: "A descriptive choice for a website, creator or digital presence." }
  ];

  let provider = null;
  let providers = [];
  let activeFilter = "all";
  let insightPayload = null;
  let pricePayload = null;

  const formatUsd = value => {
    if (value === null || value === undefined || value === "") return "Not listed";
    const number = Number(value);
    return Number.isFinite(number)
      ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(number)
      : "Not listed";
  };
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const porkbunUrl = domain => "https://porkbun.com/products/domains?search=" + encodeURIComponent(domain);
  const getPrice = ext => provider?.prices?.[ext] || null;
  const getOffers = ext => providers.filter(item => item?.prices?.[ext]).map(item => ({ ...item, price: item.prices[ext] }));
  const registrarUrl = (item, domain) => item.id === "porkbun" ? porkbunUrl(domain) : (typeof item.searchUrl === "string" ? item.searchUrl.replace("{domain}", encodeURIComponent(domain)) : "");
  const priceValue = value => value === null || value === undefined ? "Not listed" : formatUsd(value);
  const safeDate = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };
  const relativeDate = value => {
    const diff = Math.max(0, Date.now() - new Date(value).getTime());
    if (!Number.isFinite(diff)) return "time unavailable";
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return minutes + "m ago";
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + "h ago";
    return Math.floor(hours / 24) + "d ago";
  };

  function renderExtensions() {
    grid.replaceChildren();
    const available = recommendations.filter(item => (activeFilter === "all" || item.group === activeFilter) && getPrice(item.ext));
    if (!available.length) {
      grid.append(make("p", "market-empty", "No matching registrar prices are available right now. No estimated prices are shown."));
      return;
    }
    for (const item of available) {
      const price = getPrice(item.ext);
      const card = make("a", "market-extension-card");
      card.href = "/market/" + encodeURIComponent(item.ext);
      const top = make("div", "market-extension-top");
      top.append(make("strong", "", "." + item.ext), make("span", "market-category", item.label));
      const desc = make("p", "", item.text);
      const priceRow = make("div", "market-extension-price");
      priceRow.append(make("span", "", "Registration"), make("strong", "", formatUsd(price.registration)));
      const renew = make("small", "market-renewal-price", "Renewal " + formatUsd(price.renewal));
      card.append(top, desc, priceRow, renew, make("span", "market-card-link", "View price details →"));
      grid.append(card);
    }
  }

  function renderRegistrarOffers(domain, extension) {
    const offers = getOffers(extension);
    const wrap = make("section", "market-offer-panel");
    const heading = make("div", "market-offer-heading");
    heading.append(make("h3", "", "Registrar price comparison"), make("span", "", offers.length + " source" + (offers.length === 1 ? "" : "s")));
    wrap.append(heading);
    if (!offers.length) {
      wrap.append(make("p", "market-empty", "No verified registrar price is available for this extension yet. Check the registrar directly."));
      return wrap;
    }
    const table = make("div", "market-offer-list");
    offers.forEach(item => {
      const row = make("article", "market-offer-row");
      const brand = make("div", "market-offer-brand");
      brand.append(make("strong", "", item.name || item.id), make("small", "", "Source: " + (item.sourceUrl || "Registrar pricing feed")));
      const prices = make("div", "market-offer-prices");
      [["Register", item.price.registration], ["Renew", item.price.renewal], ["Transfer", item.price.transfer]].forEach(pair => {
        const cell = make("span", "market-offer-price");
        cell.append(make("small", "", pair[0]), make("strong", "", priceValue(pair[1])));
        prices.append(cell);
      });
      row.append(brand, prices);
      const url = registrarUrl(item, domain);
      if (url) {
        const action = make("a", "market-offer-link", "View at " + (item.name || item.id) + " ↗");
        action.href = url;
        action.target = "_blank";
        action.rel = "noopener noreferrer";
        row.append(action);
      }
      table.append(row);
    });
    wrap.append(table);
    const checked = offers.map(item => item.checkedAt).filter(Boolean).sort().at(-1);
    if (checked) wrap.append(make("p", "market-offer-footnote", "Source data checked " + safeDate(checked) + ". Standard prices only; premium names and checkout totals may differ."));
    return wrap;
  }

  function showRdapResult(domain, message, detail, found, record) {
    const card = make("section", "market-rdap-result");
    const header = make("div", "market-rdap-heading");
    const copy = make("div", "market-rdap-copy");
    copy.append(make("h2", "", domain), make("strong", "", message));
    header.append(copy, make("span", found ? "market-rdap-status is-record" : "market-rdap-status", found ? "REGISTERED RECORD" : "NO RECORD RETURNED"));
    card.append(header, make("p", "", detail));
    if (record) {
      const facts = make("section", "market-rdap-facts");
      facts.append(make("h3", "", "Public registration details"));
      const factGrid = make("div", "market-rdap-fact-grid");
      const registration = record.events?.find(item => /registration/i.test(item.action))?.date;
      const expiration = record.events?.find(item => /expiration/i.test(item.action))?.date;
      const factsList = [
        ["Registrar", record.registrar?.[0]?.name || "Not supplied"],
        ["Registered", registration ? new Date(registration).toLocaleDateString() : "Not supplied"],
        ["Registry expiry", expiration ? new Date(expiration).toLocaleDateString() : "Not supplied"],
        ["Status", record.status?.join(", ") || "Not supplied"],
        ["Nameservers", record.nameservers?.join(" · ") || "Not supplied"],
        ["DNSSEC", record.secureDNS?.delegationSigned === true ? "Signed" : record.secureDNS?.delegationSigned === false ? "Not signed" : "Not supplied"]
      ];
      factsList.forEach(([label, value]) => {
        const item = make("div", "market-rdap-fact");
        item.append(make("small", "", label), make("strong", "", value));
        factGrid.append(item);
      });
      facts.append(factGrid);
      card.append(facts);
    }
    card.append(renderRegistrarOffers(domain, domain.split(".").slice(1).join(".")));
    const directory = make("section", "market-registrar-directory");
    directory.append(make("h3", "", "Check registrar marketplaces"));
    directory.append(make("p", "", "Live price feeds are unavailable right now. Open the registrar directly to verify current availability and checkout price."));
    const links = make("div", "market-registrar-links");
    const encoded = encodeURIComponent(domain);
    [
      ["Porkbun", "https://porkbun.com/products/domains?search=" + encoded],
      ["Namecheap", "https://www.namecheap.com/domains/registration/results/?domain=" + encoded],
      ["Dynadot", "https://www.dynadot.com/domain/search?domain=" + encoded]
    ].forEach(([name, url]) => {
      const link = make("a", "", name + " ↗");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      links.append(link);
    });
    directory.append(links);
    card.append(directory);
    if (found) {
      const alternatives = make("section", "market-alternative-panel");
      alternatives.append(make("h3", "", "Explore the same name on other extensions"));
      const alternativeGrid = make("div", "market-alternative-grid");
      recommendations.filter(item => item.ext !== domain.split(".").slice(1).join(".")).slice(0, 6).forEach(item => {
        const candidate = domain.split(".")[0] + "." + item.ext;
        const tile = make("article", "market-alternative-card");
        tile.append(make("strong", "", candidate), make("small", "", item.label));
        const price = getPrice(item.ext);
        tile.append(make("span", "", price ? "From " + formatUsd(price.registration) : "Price unavailable"));
        const check = make("button", "", "Check RDAP");
        check.type = "button";
        check.addEventListener("click", () => checkRdap(candidate));
        tile.append(check);
        alternativeGrid.append(tile);
      });
      alternatives.append(alternativeGrid);
      card.append(alternatives);
    }
    results.replaceChildren(card);
  }

  async function loadRegistrarComparison(domain) {
    const existing = results.querySelector(".market-live-comparison");
    if (existing) existing.remove();
    const panel = make("section", "market-live-comparison");
    panel.append(make("h3", "", "Live registrar checks"));
    panel.append(make("p", "", "Checking the exact domain against connected registrar APIs. This is separate from RDAP and the public TLD price catalogue."));
    const list = make("div", "market-live-provider-grid");
    panel.append(list);
    results.querySelector(".market-rdap-result")?.append(panel);
    try {
      const response = await fetch("/api/market-compare?domain=" + encodeURIComponent(domain), { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || "Registrar comparison unavailable.");
      list.replaceChildren();
      (payload.providers || []).forEach(item => {
        const card = make("article", "market-live-provider");
        const top = make("div", "market-live-provider-head");
        top.append(make("strong", "", item.name));
        const statusLabel = item.status === "available" ? (item.availability === "available" ? "Available · verify" : item.availability === "taken" ? "Taken" : "Checked · unclear") :
          item.status === "not_configured" ? "API not connected" : item.status.replaceAll("_", " ");
        top.append(make("span", "market-live-provider-status", statusLabel));
        card.append(top);
        if (item.pricing) {
          const priceLine = make("div", "market-live-provider-prices");
          [["Register", item.pricing.registration], ["Renew", item.pricing.renewal], ["Transfer", item.pricing.transfer]].forEach(([label, value]) => {
            const cell = make("span", "");
            cell.append(make("small", "", label), make("strong", "", value === null || value === undefined ? "—" : formatUsd(value)));
            priceLine.append(cell);
          });
          card.append(priceLine);
        } else if (item.status === "not_configured") {
          card.append(make("small", "market-live-provider-note", "Connect the read-only API credentials to enable live checks."));
        } else if (item.errorCode) {
          card.append(make("small", "market-live-provider-note", "Source diagnostic: " + item.errorCode));
        }
        if (item.searchUrl) {
          const link = make("a", "", "Open registrar ↗");
          link.href = item.searchUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          card.append(link);
        }
        list.append(card);
      });
      const manual = make("article", "market-live-provider");
      manual.append(make("div", "market-live-provider-head", ""), make("strong", "", "Namecheap"));
      const link = make("a", "", "Check directly ↗");
      link.href = "https://www.namecheap.com/domains/registration/results/?domain=" + encodeURIComponent(domain);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      manual.append(make("small", "market-live-provider-note", "Direct registrar search · no API quote connected"), link);
      list.append(manual);
      const configured = payload.configuredProviders || 0;
      panel.append(make("p", "market-live-comparison-note", configured + " API provider(s) configured. A provider marked unavailable is not proof the domain is available; only its own successful response is meaningful."));
    } catch (error) {
      list.replaceChildren(make("p", "market-empty", error.message || "Registrar comparison failed."));
    }
  }

  async function checkRdap(domain) {
    results.replaceChildren(make("p", "market-empty", "Checking the authoritative RDAP service…"));
    try {
      const response = await fetch("/api/rdap-lookup?domain=" + encodeURIComponent(domain), { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || "RDAP lookup is temporarily unavailable.");
      const checked = payload.checkedAt ? " Checked at " + new Date(payload.checkedAt).toLocaleString() + "." : "";
      if (payload.found) {
        showRdapResult(domain, "This domain is already registered", "A registry returned a registration record. Check aftermarket options or explore alternatives below." + checked, true, payload.record);
        loadRegistrarComparison(domain);
      } else {
        showRdapResult(domain, "No matching RDAP record returned", (payload.note || "No record was returned.") + " This does not guarantee availability. Verify directly with a registrar." + checked, false, payload.record);
        loadRegistrarComparison(domain);
      }
    } catch (error) {
      results.replaceChildren(make("p", "market-empty", error.message || "RDAP lookup failed. Try again later."));
    }
  }

  function renderNameIdeas(name) {
    const group = purpose.value;
    const available = recommendations.filter(item => group === "all" || item.group === group);
    if (!available.length) {
      results.replaceChildren(make("p", "market-empty", "No extensions match this category."));
      return;
    }
    const heading = make("div", "market-results-heading");
    heading.append(make("h2", "", "Domain matches for " + name), make("span", "", available.length + " extension options"));
    const intro = make("p", "market-hint", "Compare source-backed registrar prices below. Availability is checked separately for each full domain.");
    const list = make("div", "market-search-results");
    for (const item of available) {
      const domain = name + "." + item.ext;
      const offers = getOffers(item.ext);
      const card = make("article", "market-result-card market-domain-match");
      const main = make("div", "market-domain-main");
      const top = make("div", "market-domain-title");
      top.append(make("h3", "", domain), make("span", "market-category", item.label));
      main.append(top, make("p", "", item.text));
      const offerStrip = make("div", "market-domain-offers");
      if (offers.length) {
        offers.forEach(offer => {
          const chip = make("div", "market-domain-offer");
          chip.append(make("small", "", offer.name || offer.id), make("strong", "", priceValue(offer.price.registration)), make("span", "", "registration"));
          if (offer.price.renewal !== null && offer.price.renewal !== undefined) chip.append(make("span", "", "Renew " + formatUsd(offer.price.renewal)));
          offerStrip.append(chip);
        });
      } else {
        offerStrip.append(make("span", "market-no-price", "No verified registrar price available"));
      }
      const actions = make("div", "market-result-actions");
      const check = make("button", "market-check-button", "Check RDAP");
      check.type = "button";
      check.addEventListener("click", () => checkRdap(domain));
      const details = make("a", "", "Price details");
      details.href = "/market/" + encodeURIComponent(item.ext);
      actions.append(check, details);
      card.append(main, offerStrip, actions);
      list.append(card);
    }
    results.replaceChildren(heading, intro, list);
  }

  function renderTrending(data) {
    const target = document.getElementById("market-trending-grid");
    if (!target) return;
    target.replaceChildren();
    if (!data?.trending?.length) {
      const fallback = make("article", "market-source-fallback");
      fallback.append(make("strong", "", "Live Doma trend feed is unavailable"));
      fallback.append(make("p", "", "We are not going to invent trending names or activity counts. You can still explore verified registry records from IANA while the Doma feed is offline."));
      const action = make("a", "", "Open TLD Registry Explorer ↗");
      action.href = "/tlds.html";
      fallback.append(action);
      target.append(fallback);
      return;
    }
    data.trending.slice(0, 8).forEach((item, index) => {
      const card = make("article", "market-trend-card");
      const top = make("div", "market-trend-top");
      top.append(make("span", "market-trend-rank", String(index + 1).padStart(2, "0")), make("span", "market-trend-badge", "DOMA INDEXED"));
      const title = make("h3", "", item.name);
      const summary = make("p", "", item.eventCount + " indexed event" + (item.eventCount === 1 ? "" : "s") + " in 7 days");
      const types = Object.entries(item.activityTypes || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([type, count]) => type + " · " + count).join(" / ");
      const meta = make("small", "market-trend-meta", types || "Activity observed");
      const footer = make("div", "market-trend-footer");
      const button = make("button", "", "Explore name ↗");
      button.type = "button";
      button.dataset.marketDomain = item.name;
      footer.append(make("span", "", "Last activity " + relativeDate(item.lastActivity)), button);
      card.append(top, title, summary, meta, footer);
      target.append(card);
    });
  }

  function renderInsights(data, prices) {
    const target = document.getElementById("market-insight-list");
    if (!target) return;
    target.replaceChildren();
    const insights = [];
    if (data?.insights?.topSuffix) {
      insights.push({
        label: "Most active extension",
        value: "." + data.insights.topSuffix.suffix,
        detail: data.insights.topSuffix.eventCount + " indexed Doma events in the seven-day sample."
      });
    }
    if (data?.insights?.topActivityType) {
      insights.push({
        label: "Dominant activity type",
        value: data.insights.topActivityType.type,
        detail: data.insights.topActivityType.eventCount + " records in the returned activity sample."
      });
    }
    if (data?.trending?.[0]) {
      insights.push({
        label: "Most active name",
        value: data.trending[0].name,
        detail: data.trending[0].eventCount + " events. This measures indexer activity, not buyer demand."
      });
    }
    const priceItems = recommendations.map(item => ({ ...item, price: prices?.[item.ext] }))
      .filter(item => item.price && Number.isFinite(Number(item.price.registration)) && Number.isFinite(Number(item.price.renewal)));
    const renewalGap = priceItems
      .map(item => ({ ext: item.ext, gap: Number(item.price.renewal) - Number(item.price.registration) }))
      .sort((a, b) => b.gap - a.gap)[0];
    if (renewalGap) {
      insights.push({
        label: "Largest renewal gap",
        value: "." + renewalGap.ext,
        detail: "Renewal is " + formatUsd(renewalGap.gap) + " above its standard registration price in the current Porkbun catalog."
      });
    }
    if (!insights.length) {
      target.append(make("p", "market-empty", "Insights will appear as soon as the connected sources return usable data."));
      return;
    }
    insights.forEach(item => {
      const row = make("div", "market-insight-row");
      row.append(make("span", "", item.label), make("strong", "", item.value), make("p", "", item.detail));
      target.append(row);
    });
  }

  function renderActivity(data) {
    const target = document.getElementById("market-activity-list");
    if (!target) return;
    target.replaceChildren();
    if (!data?.recent?.length) {
      target.append(make("p", "market-empty", "No recent named domain activity is available from Doma."));
      return;
    }
    data.recent.slice(0, 8).forEach(item => {
      const row = make("article", "market-activity-row");
      const dot = make("i", "market-activity-dot");
      const copy = make("div");
      copy.append(make("strong", "", item.name), make("small", "", item.type));
      const time = make("time", "", relativeDate(item.timestamp));
      time.dateTime = item.timestamp;
      row.append(dot, copy, time);
      target.append(row);
    });
  }

  function updateSnapshot(data) {
    const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
    set("market-stat-events", data ? String(data.sampleSize) : "Offline");
    set("market-stat-names", data ? String(data.distinctNames) : "—");
    set("market-stat-suffix", data?.insights?.topSuffix ? "." + data.insights.topSuffix.suffix : "—");
    set("market-stat-suffix-meta", data?.insights?.topSuffix ? data.insights.topSuffix.eventCount + " observed events" : "Doma feed unavailable");
    set("market-updated-at", data?.checkedAt ? "Doma checked " + safeDate(data.checkedAt) : "Doma source unavailable");
    const state = document.getElementById("market-source-doma");
    if (state) state.textContent = data ? "Available" : "Unavailable";
    const radar = document.getElementById("market-radar-state");
    if (radar) radar.textContent = data ? "SOURCE CONNECTED" : "SOURCE OFFLINE";
  }

  function renderSourceStatus() {
    const count = pricePayload?.extensions?.length || 0;
    const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
    set("market-stat-price-count", count ? String(count) : "Offline");
    set("market-source-pricing", provider ? "Available" : "Unavailable");
    if (sourceStatus) sourceStatus.textContent = provider
      ? "PORKBUN · " + count + " EXTENSIONS · CHECKED " + safeDate(provider.checkedAt)
      : "PORKBUN PRICE SOURCE UNAVAILABLE";
  }

  async function loadInsights(force = false) {
    const target = document.getElementById("market-trending-grid");
    if (target && !insightPayload) target.replaceChildren(make("p", "market-empty", "Reading Doma's indexed activity…"));
    try {
      const response = await fetch("/api/market-insights" + (force ? "?refresh=1" : ""), { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        const error = new Error(payload.error || "Doma market signals are unavailable.");
        error.code = payload.errorCode || "DOMA_SOURCE_ERROR";
        error.upstreamStatus = payload.upstreamStatus;
        throw error;
      }
      insightPayload = payload;
      renderTrending(payload);
      renderInsights(payload, provider?.prices);
      renderActivity(payload);
      updateSnapshot(payload);
      const note = document.getElementById("market-trending-note");
      if (note) note.textContent = payload.methodology || "Trend ranking is based on observed indexed activity.";
      const stream = document.getElementById("market-stream-state");
      if (stream) stream.textContent = "DOMA · " + payload.sampleSize + " EVENTS";
    } catch (error) {
      insightPayload = null;
      renderTrending(null);
      renderInsights(null, provider?.prices);
      renderActivity(null);
      updateSnapshot(null);
      const target = document.getElementById("market-trending-grid");
      if (target) target.replaceChildren(make("p", "market-empty", (error.message || "Doma market signals are temporarily unavailable. No trend data is estimated.") + (error.code ? " [" + error.code + (error.upstreamStatus ? " · HTTP " + error.upstreamStatus : "") + "]" : "")));
      const stream = document.getElementById("market-stream-state");
      if (stream) stream.textContent = "SOURCE UNAVAILABLE";
    }
  }

  async function loadPricing() {
    try {
      const response = await fetch("/api/market-pricing", { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok || !Array.isArray(payload.providers)) {
        const error = new Error(payload.error || "Pricing source unavailable.");
        error.code = payload.errorCode || "REGISTRAR_PRICING_UNAVAILABLE";
        error.upstreamStatus = payload.upstreamStatus;
        throw error;
      }
      pricePayload = payload;
      providers = payload.providers.filter(item => item && item.prices && typeof item.prices === "object");
      provider = providers.find(item => item.id === "porkbun") || providers[0] || null;
      if (!providers.length) throw new Error("No supported registrar pricing provider returned data.");
      renderExtensions();
      renderSourceStatus();
      if (insightPayload) renderInsights(insightPayload, provider.prices);
    } catch (error) {
      if (sourceStatus) sourceStatus.textContent = "REGISTRAR PRICE FEED OFFLINE";
      grid.replaceChildren(make("p", "market-empty", (error.message || "Registrar prices are temporarily unavailable. No estimated prices are shown.") + (error.code ? " [" + error.code + (error.upstreamStatus ? " · HTTP " + error.upstreamStatus : "") + "]" : "")));
      renderSourceStatus();
      loadRegistrySnapshot();
    }
  }

  async function loadRegistrySnapshot() {
    try {
      const response = await fetch("/api/tld-registry", { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok || !Array.isArray(payload.domains)) return;
      const active = payload.domains.filter(item => item.status === "active");
      const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
      set("market-stat-names", active.length.toLocaleString() + " active TLDs");
      set("market-stat-suffix", "IANA");
      set("market-stat-suffix-meta", "Verified registry dataset");
      set("market-updated-at", "IANA checked " + safeDate(payload.retrievedAt));
      set("market-stat-price-count", "Offline");
      const insightTarget = document.getElementById("market-insight-list");
      if (insightTarget && !insightPayload) {
        insightTarget.replaceChildren();
        const samples = [".com", ".xyz", ".org"].map(ext => payload.domains.find(item => item.name === ext.slice(1))).filter(Boolean);
        samples.forEach(item => {
          const row = make("div", "market-insight-row");
          row.append(make("span", "", "IANA registry · " + item.status), make("strong", "", "." + item.name), make("p", "", (item.manager || "Registry manager not listed") + " · " + (item.nameserverCount ?? "—") + " nameservers · " + (item.dsRecordCount ?? "—") + " DS records"));
          insightTarget.append(row);
        });
        if (!samples.length) insightTarget.append(make("p", "market-empty", "IANA registry is available, but the featured TLD records were not present."));
      }
      const activityTarget = document.getElementById("market-activity-list");
      if (activityTarget && !insightPayload) {
        activityTarget.replaceChildren();
        activityTarget.append(make("p", "market-empty", "Doma event stream is offline. IANA registry metadata is available above; this is not a substitute for live on-chain activity."));
      }
    } catch {}
  }

  function renderExtensionDirectoryFallback() {
    grid.replaceChildren();
    const note = make("p", "market-hint", "Live price quotes are offline. These extension choices remain searchable at registrar websites; no prices or availability are estimated.");
    grid.append(note);
    recommendations.filter(item => activeFilter === "all" || item.group === activeFilter).forEach(item => {
      const card = make("article", "market-extension-card market-extension-unpriced");
      const top = make("div", "market-extension-top");
      top.append(make("strong", "", "." + item.ext), make("span", "market-category", item.label));
      card.append(top, make("p", "", item.text), make("small", "", "Live quote unavailable"));
      const link = make("a", "", "Search this extension ↗");
      link.href = "https://porkbun.com/products/domains?search=yourname." + item.ext;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      card.append(link);
      grid.append(card);
    });
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const value = input.value.trim().toLowerCase();
    if (!value) {
      results.replaceChildren(make("p", "market-empty", "Enter a name or a full domain first."));
      return;
    }
    if (value.includes(".")) {
      checkRdap(value);
      return;
    }
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value)) {
      results.replaceChildren(make("p", "market-empty", "Use a simple name without spaces or punctuation, or enter a full domain such as example.com."));
      return;
    }
    renderNameIdeas(value);
  });

  purpose.addEventListener("change", () => {
    activeFilter = purpose.value;
    document.querySelectorAll(".market-filter").forEach(button => button.classList.toggle("is-active", button.dataset.filter === activeFilter));
    renderExtensions();
    if (input.value.trim() && !input.value.includes(".")) {
      const value = input.value.trim().toLowerCase();
      if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value)) renderNameIdeas(value);
    }
  });

  document.querySelectorAll(".market-filter").forEach(button => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    purpose.value = activeFilter;
    document.querySelectorAll(".market-filter").forEach(item => item.classList.toggle("is-active", item === button));
    renderExtensions();
  }));

  document.getElementById("market-refresh")?.addEventListener("click", event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = "Refreshing…";
    loadInsights(true).finally(() => {
      button.disabled = false;
      button.textContent = "Refresh signals ↻";
    });
  });

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-market-domain]");
    if (!button) return;
    input.value = button.dataset.marketDomain || "";
    input.focus();
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    renderNameIdeas(input.value);
  });

  async function init() {
    await Promise.all([loadPricing(), loadInsights(), loadRegistrySnapshot()]);
    window.setInterval(() => loadInsights(false), 120000);
  }
  init();
})();
