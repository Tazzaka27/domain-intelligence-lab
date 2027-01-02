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
  let activePage = 1;
  const PAGE_SIZE = 60;
  const extensionSearch = document.getElementById("market-extension-search");
  const pagination = document.getElementById("market-extension-pagination");
  let insightPayload = null;
  let pricePayload = null;
  const restrictedMarketNameLabels = new Set(["nazi", "nazis", "hitler", "heilhitler", "kkk", "whitepower", "whitesupremacy", "whitesupremacist", "aryanbrotherhood"]);
  const isPubliclyDisplayableMarketName = value => typeof value === "string" && !value.trim().toLowerCase().replace(/\.$/, "").split(".").some(label => restrictedMarketNameLabels.has(label.replace(/[^a-z0-9]/g, "")));
  const formatPublishedPrice = (value, kind) => {
    if (value === null || value === undefined || value === "") return "Not listed";
    const number = Number(value);
    if (!Number.isFinite(number)) return "Not listed";
    if ((kind === "registration" || kind === "renewal") && number === 0) return "Not available";
    return formatUsd(number);
  };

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
  const priceValue = (value, kind) => formatPublishedPrice(value, kind);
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

  const extensionPriority = (a, b) => {
    const ai = recommendations.findIndex(item => item.ext === a.ext);
    const bi = recommendations.findIndex(item => item.ext === b.ext);
    return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi) || a.ext.localeCompare(b.ext);
  };
  function renderExtensions() {
    if (!provider?.prices) return;
    const query = (extensionSearch?.value || "").trim().toLowerCase().replace(/^\./, "");
    const available = Object.keys(provider.prices).map(ext => {
      const known = recommendations.find(item => item.ext === ext);
      return { ext, group: known?.group || "other", label: known?.label || "Other", text: known?.text || "Standard price published in the Porkbun public TLD catalog." };
    }).filter(item => (activeFilter === "all" || item.group === activeFilter) &&
      (!query || item.ext.includes(query)))
      .sort((a, b) => {
        if (!query) return extensionPriority(a, b);
        const aExact = a.ext === query ? 0 : 1;
        const bExact = b.ext === query ? 0 : 1;
        const aPrefix = a.ext.startsWith(query) ? 0 : 1;
        const bPrefix = b.ext.startsWith(query) ? 0 : 1;
        return aExact - bExact || aPrefix - bPrefix || extensionPriority(a, b);
      });
    const pageCount = Math.max(1, Math.ceil(available.length / PAGE_SIZE));
    activePage = Math.min(activePage, pageCount);
    const pageItems = available.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
    grid.replaceChildren();
    if (!available.length) {
      grid.append(make("p", "market-empty", "No matching priced extensions. No prices are estimated."));
    }
    for (const item of pageItems) {
      const price = getPrice(item.ext);
      const card = make("a", "market-extension-card");
      card.href = "/market/" + encodeURIComponent(item.ext);
      const top = make("div", "market-extension-top");
      top.append(make("strong", "", "." + item.ext), make("span", "market-category", item.label));
      const desc = make("p", "", item.text);
      const priceRow = make("div", "market-extension-price");
      priceRow.append(make("span", "", "Standard registration"), make("strong", "", formatPublishedPrice(price.registration, "registration")));
      const renew = make("small", "market-renewal-price", "Standard renewal " + formatPublishedPrice(price.renewal, "renewal"));
      card.append(top, desc, priceRow, renew, make("span", "market-card-link", "View price details →"));
      grid.append(card);
    }
    if (pagination) {
      pagination.replaceChildren();
      if (pageCount > 1) {
        const summary = make("span", "market-pagination-summary", "Page " + activePage + " of " + pageCount + " · " + available.length + " extensions");
        const previous = make("button", "market-page-button", "Previous");
        previous.type = "button"; previous.disabled = activePage === 1;
        previous.addEventListener("click", () => { activePage--; renderExtensions(); });
        const next = make("button", "market-page-button", "Next");
        next.type = "button"; next.disabled = activePage === pageCount;
        next.addEventListener("click", () => { activePage++; renderExtensions(); });
        pagination.append(previous, summary, next);
      }
    }
    const status = document.getElementById("market-source-status");
    if (status) status.textContent = available.length + " priced extensions · page " + activePage + " of " + pageCount;
  }

  function renderRegistrarOffers(domain, extension) {
    const offers = getOffers(extension);
    const wrap = make("section", "market-offer-panel");
    const heading = make("div", "market-offer-heading");
    heading.append(
      make("h3", "", "Standard ." + extension + " price reference"),
      make("span", "", offers.length + " catalog source" + (offers.length === 1 ? "" : "s"))
    );
    wrap.append(heading);
    if (!offers.length) {
      wrap.append(make("p", "market-empty", "No verified standard price is available for this extension. Check the registrar directly."));
      return wrap;
    }
    const table = make("div", "market-offer-list");
    offers.forEach(item => {
      const row = make("article", "market-offer-row");
      const brand = make("div", "market-offer-brand");
      brand.append(make("strong", "", item.name || item.id), make("small", "", "Standard TLD catalog"));
      const prices = make("div", "market-offer-prices");
      [["Register", item.price.registration, "registration"], ["Renew", item.price.renewal, "renewal"], ["Transfer", item.price.transfer, "transfer"]].forEach(pair => {
        const cell = make("span", "market-offer-price");
        cell.append(make("small", "", pair[0]), make("strong", "", priceValue(pair[1], pair[2])));
        prices.append(cell);
      });
      const action = make("a", "market-offer-link", "Check domain ↗");
      action.href = porkbunUrl(domain);
      action.target = "_blank";
      action.rel = "noopener noreferrer";
      row.append(brand, prices, action);
      table.append(row);
    });
    wrap.append(table);
    const checked = offers.map(item => item.checkedAt).filter(Boolean).sort().at(-1);
    if (checked) wrap.append(make("p", "market-offer-footnote", "Catalog checked " + safeDate(checked) + ". This is the standard ." + extension + " rate, not an exact-name quote. Premium names, coupons, taxes and checkout totals may differ."));
    return wrap;
  }

  const rdapUnavailableExtensions = new Set();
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
    directory.append(make("h3", "", found ? "Explore registrar options" : "Verify exact availability"));
    directory.append(make("p", "", found
      ? "RDAP returned a registration record. These links open registrar search pages; they do not imply the name is available for registration."
      : "No RDAP record is not proof of availability. Check the exact name at a registrar; final availability and checkout pricing are confirmed there."));
    const links = make("div", "market-registrar-links");
    const encoded = encodeURIComponent(domain);
    [
      ["Porkbun", "https://porkbun.com/products/domains?search=" + encoded],
      ["Namecheap", "https://www.namecheap.com/domains/registration/results/?domain=" + encoded],
      ["Dynadot", "https://www.dynadot.com/domain/search?domain=" + encoded],
      ["GoDaddy", "https://www.godaddy.com/domainsearch/find?domainToCheck=" + encoded]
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
      Object.keys(provider?.prices || {}).filter(ext => ext !== domain.split(".").slice(1).join(".")).sort().slice(0, 6).map(ext => recommendations.find(item => item.ext === ext) || { ext, label: "Other" }).forEach(item => {
        const candidate = domain.split(".")[0] + "." + item.ext;
        const tile = make("article", "market-alternative-card");
        tile.append(make("strong", "", candidate), make("small", "", item.label));
        const price = getPrice(item.ext);
        tile.append(make("span", "", price ? "Standard TLD price " + formatUsd(price.registration) : "Standard price unavailable"));
        if (!rdapUnavailableExtensions.has(item.ext)) {
          const check = make("button", "", "Check RDAP");
          check.type = "button";
          check.addEventListener("click", () => checkRdap(candidate, check));
          tile.append(check);
        }
        alternativeGrid.append(tile);
      });
      alternatives.append(alternativeGrid);
      card.append(alternatives);
    }
    results.replaceChildren(card);
  }

  async function checkRdap(domain, trigger = null) {
    const extension = String(domain).split(".").slice(1).join(".").toLowerCase();
    if (rdapUnavailableExtensions.has(extension)) {
      const warning = make("p", "market-empty market-inline-warning", "IANA does not list an RDAP service for ." + extension + ". The available search results are kept below.");
      results.prepend(warning);
      if (trigger) trigger.remove();
      return;
    }
    const previous = [...results.childNodes];
    results.prepend(make("p", "market-empty market-inline-status", "Checking the registry's RDAP service…"));
    try {
      const response = await fetch("/api/rdap-lookup?domain=" + encodeURIComponent(domain), { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok) {
        const error = new Error(payload.error || "RDAP lookup is temporarily unavailable.");
        error.code = payload.code || payload.errorCode;
        throw error;
      }
      const checked = payload.checkedAt ? " Checked at " + new Date(payload.checkedAt).toLocaleString() + "." : "";
      if (payload.found) {
        showRdapResult(domain, "This domain is already registered", "A registry returned a registration record. Check aftermarket options or explore alternatives below." + checked, true, payload.record);
      } else {
        const note = String(payload.note || "No matching RDAP object was returned.")
          .replace(/(?:\s*This does not guarantee(?: registration)? availability\.?)+/gi, "")
          .replace(/\s*Verify directly with a registrar\.?/gi, "")
          .trim();
        showRdapResult(domain, "No matching RDAP record returned", note + " No RDAP record is not proof of availability. Confirm the exact name with a registrar." + checked, false, payload.record);
      }
    } catch (error) {
      if (error.code === "NO_SERVICE" || /IANA does not list an RDAP service/i.test(error.message)) {
        rdapUnavailableExtensions.add(extension);
        if (trigger) trigger.remove();
      }
      results.replaceChildren(...previous, make("p", "market-empty market-inline-warning", error.message || "RDAP lookup failed. Try again later. The existing result set remains available."));
    }
  }

  function renderNameIdeas(name) {
    const normalizedName = String(name || "").trim().split(".")[0].toLowerCase();
    const group = purpose.value;
    const available = Object.keys(provider?.prices || {})
      .filter(ext => group === "all" || (recommendations.find(item => item.ext === ext)?.group || "other") === group)
      .map(ext => recommendations.find(item => item.ext === ext) || { ext, group: "other", label: "Other", text: "Standard price published in the Porkbun catalog." })
      .sort((a, b) => extensionPriority(a, b));
    if (!available.length) {
      results.replaceChildren(make("p", "market-empty", "No extensions match this category."));
      return;
    }
    const heading = make("div", "market-results-heading");
    heading.append(make("h2", "", "Domain matches for " + normalizedName), make("span", "", Math.min(available.length, 12) + " of " + available.length + " extension options"));
    const intro = make("p", "market-hint", "Popular extensions appear first. Compare registration and renewal costs; availability is checked separately for each full domain.");
    const list = make("div", "market-search-results");
    const visibleIdeas = available.slice(0, 12);
    for (const item of visibleIdeas) {
      const domain = normalizedName + "." + item.ext;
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
          chip.append(make("small", "", offer.name || offer.id), make("strong", "", priceValue(offer.price.registration, "registration")), make("span", "", "standard TLD rate"));
          if (offer.price.renewal !== null && offer.price.renewal !== undefined) chip.append(make("span", "", "Renew " + formatPublishedPrice(offer.price.renewal, "renewal")));
          offerStrip.append(chip);
        });
      } else {
        offerStrip.append(make("span", "market-no-price", "No verified registrar price available"));
      }
      const actions = make("div", "market-result-actions");
      if (!rdapUnavailableExtensions.has(item.ext)) {
        const check = make("button", "market-check-button", "Check RDAP");
        check.type = "button";
        check.addEventListener("click", () => checkRdap(domain, check));
        actions.append(check);
      }
      const details = make("a", "", "Price details");
      details.href = "/market/" + encodeURIComponent(item.ext);
      actions.append(details);
      card.append(main, offerStrip, actions);
      const registration = Number(offers[0]?.price?.registration);
      const renewal = Number(offers[0]?.price?.renewal);
      if (Number.isFinite(registration) && registration > 0 && Number.isFinite(renewal) && renewal > 0 && renewal > registration) {
        card.append(make("p", "market-renewal-warning", "Renewal is " + formatUsd(renewal - registration) + " higher than registration."));
      }
      list.append(card);
    }
    results.replaceChildren(heading, intro, list);
    if (available.length > visibleIdeas.length) {
      const more = make("button", "market-load-more", "Lihat lagi (" + (available.length - visibleIdeas.length) + ")");
      more.type = "button";
      more.addEventListener("click", () => {
        for (const item of available.slice(visibleIdeas.length)) {
          const domain = normalizedName + "." + item.ext;
          const offers = getOffers(item.ext);
          const card = make("article", "market-result-card market-domain-match");
          const main = make("div", "market-domain-main");
          const top = make("div", "market-domain-title");
          top.append(make("h3", "", domain), make("span", "market-category", item.label));
          main.append(top, make("p", "", item.text));
          const offerStrip = make("div", "market-domain-offers");
          offers.forEach(offer => {
            const chip = make("div", "market-domain-offer");
            chip.append(make("small", "", offer.name || offer.id), make("strong", "", priceValue(offer.price.registration, "registration")), make("span", "", "standard TLD rate"));
            if (offer.price.renewal !== null && offer.price.renewal !== undefined) chip.append(make("span", "", "Renew " + formatPublishedPrice(offer.price.renewal, "renewal")));
            offerStrip.append(chip);
          });
          const actions = make("div", "market-result-actions");
          if (!rdapUnavailableExtensions.has(item.ext)) {
            const check = make("button", "market-check-button", "Check RDAP");
            check.type = "button";
            check.addEventListener("click", () => checkRdap(domain, check));
            actions.append(check);
          }
          const details = make("a", "", "Price details");
          details.href = "/market/" + encodeURIComponent(item.ext);
          actions.append(details);
          card.append(main, offerStrip, actions);
          const registration = Number(offers[0]?.price?.registration);
          const renewal = Number(offers[0]?.price?.renewal);
          if (Number.isFinite(registration) && registration > 0 && Number.isFinite(renewal) && renewal > 0 && renewal > registration) {
            card.append(make("p", "market-renewal-warning", "Renewal is " + formatUsd(renewal - registration) + " higher than registration."));
          }
          list.append(card);
        }
        more.remove();
      });
      results.append(more);
    }
  }

  function renderTrending(data) {
    const target = document.getElementById("market-trending-grid");
    if (!target) return;
    target.replaceChildren();
    const trending = (data?.trending || []).filter(item => isPubliclyDisplayableMarketName(item?.name)).slice(0, 8);
    if (!data?.trending?.length && !(data?.excludedActivityCount > 0)) {
      const fallback = make("article", "market-source-fallback");
      fallback.append(make("strong", "", "Live Doma trend feed is unavailable"));
      fallback.append(make("p", "", "We are not going to invent trending names or activity counts. You can still explore verified registry records from IANA while the Doma feed is offline."));
      const action = make("a", "", "Open TLD Registry Explorer ↗");
      action.href = "/tlds.html";
      fallback.append(action);
      target.append(fallback);
      return;
    }
    if (!trending.length) {
      target.append(make("p", "market-empty", "No suitable domain names are available for public display in the current Doma sample."));
      return;
    }
    trending.forEach((item, index) => {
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
      button.dataset.marketDomain = String(item.name || "").split(".")[0];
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
    const safeTrending = (data?.trending || []).filter(item => isPubliclyDisplayableMarketName(item?.name));
    if (safeTrending[0]) {
      insights.push({
        label: "Most active name",
        value: safeTrending[0].name,
        detail: safeTrending[0].eventCount + " events. This measures indexer activity, not buyer demand."
      });
    }
    const priceItems = recommendations.map(item => ({ ...item, price: prices?.[item.ext] }))
      .filter(item => item.price && item.price.registration !== null && item.price.registration !== undefined && item.price.renewal !== null && item.price.renewal !== undefined && Number.isFinite(Number(item.price.registration)) && Number(item.price.registration) > 0 && Number.isFinite(Number(item.price.renewal)) && Number(item.price.renewal) > 0);
    const renewalGap = priceItems
      .map(item => ({ ext: item.ext, gap: Number(item.price.renewal) - Number(item.price.registration) }))
      .sort((a, b) => b.gap - a.gap)[0];
    if (renewalGap) {
      insights.push({
        label: "Largest renewal gap",
        value: "." + renewalGap.ext,
        detail: "Standard renewal is " + formatUsd(renewalGap.gap) + " above registration in Porkbun's public TLD catalog; not an exact-name quote."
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
    const recent = (data?.recent || []).filter(item => isPubliclyDisplayableMarketName(item?.name)).slice(0, 8);
    if (!recent.length) {
      target.append(make("p", "market-empty", (data?.recent?.length || data?.excludedActivityCount > 0) ? "No suitable domain names are available for public display in the current Doma sample." : "No recent named domain activity is available from Doma."));
      return;
    }
    recent.forEach(item => {
      const row = make("article", "market-activity-row");
      const dot = make("i", "market-activity-dot");
      const copy = make("div", "market-activity-copy");
      const name = make("strong", "", item.name);
      const meta = make("div", "market-activity-meta");
      meta.append(make("span", "market-activity-type", item.type));
      if (item.networkId) meta.append(make("span", "market-activity-network", "Network " + item.networkId));
      copy.append(name, meta);
      const time = make("time", "", relativeDate(item.timestamp));
      time.dateTime = item.timestamp;
      time.title = safeDate(item.timestamp);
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
    if (state) state.textContent = data ? "Live" : "Offline";
    updateRadarState();
  }

  function updateRadarState() {
    const radar = document.getElementById("market-radar-state");
    if (!radar) return;
    const live = [insightPayload ? "DOMA" : null, provider ? "PORKBUN" : null].filter(Boolean);
    radar.textContent = live.length ? live.join(" + ") + " LIVE" : "NO LIVE FEEDS";
  }

  function renderSourceStatus() {
    const count = pricePayload?.extensions?.length || 0;
    const set = (id, value) => { const node = document.getElementById(id); if (node) node.textContent = value; };
    set("market-stat-price-count", count ? String(count) : "Offline");
    set("market-source-pricing", provider ? "Live catalog" : "Offline");
    if (sourceStatus) sourceStatus.textContent = provider
      ? "PORKBUN PUBLIC CATALOG · " + count + " TLDS · CHECKED " + safeDate(provider.checkedAt)
      : "PORKBUN CATALOG OFFLINE";
    updateRadarState();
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
        const error = new Error(payload.error || "Porkbun public TLD catalog unavailable.");
        error.code = payload.errorCode || "PORKBUN_CATALOG_UNAVAILABLE";
        error.upstreamStatus = payload.upstreamStatus;
        throw error;
      }
      pricePayload = payload;
      providers = payload.providers.filter(item => item?.id === "porkbun" && item.prices && typeof item.prices === "object");
      provider = providers[0] || null;
      if (!provider) throw new Error("Porkbun returned no usable TLD price catalog.");
      renderExtensions();
      renderSourceStatus();
      if (insightPayload) renderInsights(insightPayload, provider.prices);
    } catch (error) {
      pricePayload = null;
      providers = [];
      provider = null;
      renderExtensionDirectoryFallback();
      renderSourceStatus();
      if (sourceStatus) sourceStatus.textContent = (error.message || "Porkbun public TLD catalog unavailable.") + (error.code ? " [" + error.code + (error.upstreamStatus ? " · HTTP " + error.upstreamStatus : "") + "]" : "");
    }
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

  extensionSearch?.addEventListener("input", () => { activePage = 1; renderExtensions(); });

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

  document.getElementById("market-radar-refresh")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    if (button.disabled) return;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    const state = document.getElementById("market-radar-state");
    if (state) state.textContent = "REFRESHING SOURCES";
    try {
      await Promise.allSettled([loadPricing(), loadInsights(true)]);
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      updateRadarState();
    }
  });

  async function init() {
    await Promise.all([loadPricing(), loadInsights()]);
    window.setInterval(() => loadInsights(false), 120000);
  }
  init();
})();
