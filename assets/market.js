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
    { ext: "ai", group: "technology", label: "Technology", text: "Often chosen by AI and technology projects; check renewal cost carefully." },
    { ext: "io", group: "technology", label: "Technology", text: "Popular in technology communities; compare the renewal price before choosing." },
    { ext: "me", group: "personal", label: "Personal", text: "A concise option for a personal site, portfolio or identity." },
    { ext: "xyz", group: "personal", label: "Personal", text: "A flexible, general-purpose option for experiments and new projects." },
    { ext: "online", group: "personal", label: "Personal", text: "A descriptive choice for a website, creator or digital presence." }
  ];

  let catalog = null;
  let provider = null;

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

  function renderExtensions() {
    grid.replaceChildren();
    const group = purpose.value;
    const available = recommendations.filter(item => (group === "all" || item.group === group) && getPrice(item.ext));
    if (!available.length) {
      grid.append(make("p", "market-empty", "No matching prices are available from the current registrar source. Try another category."));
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
      card.append(top, desc, priceRow, make("span", "market-card-link", "View price details →"));
      grid.append(card);
    }
  }

  function showRdapResult(domain, message, detail, found) {
    const card = make("section", "market-rdap-result");
    const heading = make("strong", "", message);
    const paragraph = make("p", "", detail);
    const meta = make("p", "", "");
    const actions = make("div", "market-result-actions");
    const buy = make("a", "market-primary-action", "Check & buy on Porkbun ↗");
    buy.href = porkbunUrl(domain);
    buy.target = "_blank";
    buy.rel = "noopener noreferrer";
    actions.append(buy);
    const extension = domain.split(".").slice(1).join(".");
    if (getPrice(extension)) {
      const pricingLink = make("a", "", "View ." + extension + " prices");
      pricingLink.href = "/market/" + encodeURIComponent(extension);
      actions.append(pricingLink);
    }
    card.append(heading, paragraph, meta, actions);
    results.replaceChildren(card);
  }

  async function checkRdap(domain) {
    results.replaceChildren(make("p", "market-empty", "Checking the authoritative RDAP service…"));
    try {
      const response = await fetch("/api/rdap-lookup?domain=" + encodeURIComponent(domain), { headers: { Accept: "application/json" } });
      let payload;
      try { payload = await response.json(); }
      catch { throw new Error("RDAP response could not be read. Try again later."); }
      if (!response.ok || !payload.ok) throw new Error(payload.error || "RDAP lookup is temporarily unavailable.");
      const checked = payload.checkedAt ? " Checked at " + new Date(payload.checkedAt).toLocaleString() + "." : "";
      if (payload.found) {
        showRdapResult(domain, "RDAP record found", "A registry returned a domain object. This usually means the domain is registered; check the registrar for current purchase options." + checked, true);
      } else {
        showRdapResult(domain, "No matching RDAP record returned", (payload.note || "No record was returned.") + " This does not guarantee that the name is available." + checked, false);
      }
    } catch (error) {
      results.replaceChildren(make("p", "market-empty", error.message || "RDAP lookup failed. Try again later."));
    }
  }

  function renderNameIdeas(name) {
    const group = purpose.value;
    const available = recommendations.filter(item => (group === "all" || item.group === group) && getPrice(item.ext));
    if (!available.length) {
      results.replaceChildren(make("p", "market-empty", "No registrar prices are available for this category right now."));
      return;
    }
    const heading = make("h2", "", "Name ideas for " + name);
    const intro = make("p", "market-hint", "Choose an extension, then check the full domain with RDAP. A missing RDAP record is not proof of availability.");
    const list = make("div", "market-search-results");
    for (const item of available) {
      const domain = name + "." + item.ext;
      const price = getPrice(item.ext);
      const card = make("article", "market-result-card");
      const copy = make("div");
      copy.append(make("h3", "", domain), make("p", "", item.text + " Standard registration: " + formatUsd(price.registration) + "."));
      const actions = make("div", "market-result-actions");
      const check = make("button", "", "Check RDAP");
      check.type = "button";
      check.addEventListener("click", () => checkRdap(domain));
      const details = make("a", "", "Price details");
      details.href = "/market/" + encodeURIComponent(item.ext);
      actions.append(check, details);
      card.append(copy, actions);
      list.append(card);
    }
    results.replaceChildren(heading, intro, list);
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
    renderExtensions();
    if (input.value.trim() && !input.value.includes(".")) {
      const value = input.value.trim().toLowerCase();
      if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value)) renderNameIdeas(value);
    }
  });

  async function init() {
    try {
      const response = await fetch("/api/market-pricing", { headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok || !payload.ok || !Array.isArray(payload.providers)) throw new Error(payload.error || "Pricing source unavailable.");
      catalog = payload;
      provider = catalog.providers.find(item => item.id === "porkbun") || null;
      if (!provider) throw new Error("No supported registrar pricing provider returned data.");
      if (sourceStatus) sourceStatus.textContent = "PRICES FROM PORKBUN · CHECKED " + new Date(provider.checkedAt).toLocaleString();
      renderExtensions();
    } catch (error) {
      if (sourceStatus) sourceStatus.textContent = "PRICING SOURCE UNAVAILABLE";
      grid.replaceChildren(make("p", "market-empty", error.message || "Registrar prices are temporarily unavailable. No estimated prices are shown."));
    }
  }

  init();
})();
