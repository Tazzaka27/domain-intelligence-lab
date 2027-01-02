(() => {
  const addressInput = document.querySelector("#doma-wallet-input");
  const chainSelect = document.querySelector("#wallet-balance-chain");
  const button = document.querySelector("#wallet-names-submit");
  const output = document.querySelector("#wallet-names-result");
  if (!addressInput || !chainSelect || !button || !output) return;
  const addressPattern = /^0x[a-fA-F0-9]{40}$/;
  const isCurrent = (address, chain) => addressInput.value.trim() === address && chainSelect.value === chain;
  const chainLabel = chain => chain === "base" ? "Base" : "Ethereum";
  const baseRelationItems = new Map();
  let primaryBasenamePayload = null;
  const formatDate = value => {
    if (value == null || value === "") return "";
    let dateValue = value;
    if (typeof value === "number" || (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim()))) {
      const numeric = Number(value);
      dateValue = new Date(numeric < 1e12 ? numeric * 1000 : numeric);
    } else {
      dateValue = new Date(value);
    }
    return Number.isNaN(dateValue.getTime()) ? String(value) : dateValue.toLocaleString();
  };
  const statusLabel = value => {
    if (value == null || value === "") return "Status unavailable";
    return String(value).replace(/[_-]+/g, " ").replace(/\b\w/g, char => char.toUpperCase());
  };
  const statusFor = item => item?.status ?? item?.expiry_status ?? item?.expiryStatus ?? null;
  const nameOf = item => String(item?.name || item?.full_name || item?.label || "");
  const matchesChain = (item, chain) => {
    const name = nameOf(item).toLowerCase();
    return chain === "base" ? name.endsWith(".base.eth") : name.endsWith(".eth") && !name.endsWith(".base.eth");
  };
  const addText = (parent, tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value == null || value === "" ? "" : String(value);
    parent.append(node);
    return node;
  };
  const renderNameCard = (item, relationships = []) => {
    const card = document.createElement("article");
    card.className = "wallet-name-card";
    addText(card, "strong", "wallet-name-title", nameOf(item) || "Unnamed indexed record");
    const details = document.createElement("dl");
    const expiry = item.expires_at ?? item.expiry_date ?? item.expiry;
    const status = statusFor(item);
    const rows = [
      ["Relationship", relationships.length ? relationships.join(" + ") : null],
      ["Namespace", item.namespace || item.namespace_id],
      ["Chain ID", item.chain_id || item.chainId],
      ["Owner", item.owner || item.registrant || item.token_owner],
      ["Manager", item.manager || item.controller],
      ["Token ID", item.tokenId || item.token_id],
      ["Status", statusLabel(status)],
      ["Grace ends", item.grace_ends_at ? formatDate(item.grace_ends_at) : null],
      ["Expires", expiry != null && expiry !== "" ? formatDate(expiry) : null]
    ];
    for (const [label, value] of rows) {
      if (value == null || value === "") continue;
      const wrapper = document.createElement("div");
      addText(wrapper, "dt", "", label);
      addText(wrapper, "dd", label === "Status" && status ? "wallet-name-status wallet-name-status-" + String(status).toLowerCase().replace(/[^a-z0-9]+/g, "-") : "", value);
      details.append(wrapper);
    }
    card.append(details);
    return card;
  };
  const renderBaseNameCards = section => {
    let cards = section.querySelector("[data-base-name-cards]");
    if (!cards) {
      cards = document.createElement("div");
      cards.dataset.baseNameCards = "true";
      section.append(cards);
    }
    cards.replaceChildren();
    if (!baseRelationItems.size) addText(cards, "p", "wallet-names-empty", "No Base Basenames returned by the available indexers. This is not proof that the wallet has no names.");
    for (const entry of baseRelationItems.values()) cards.append(renderNameCard(entry.item, Array.from(entry.relationships)));
  };
  const nextCursor = payload => payload.page?.next_cursor || payload.page?.nextCursor || null;
  const addLoadMore = (relation, address, chain, provider, cursor, section, previousButton = null) => {
    if (previousButton) previousButton.remove();
    if (!cursor) return;
    const more = document.createElement("button");
    more.type = "button";
    more.className = "button secondary";
    more.textContent = "Load more";
    more.addEventListener("click", () => loadRelation(relation, address, chain, provider, cursor, section, more));
    section.append(more);
  };
  const renderRelation = (relation, address, chain, payload, existingSection = null, restoreButton = null) => {
    if (chain === "base") {
      let section = existingSection || output.querySelector("[data-base-relations]");
      if (!section) {
        section = document.createElement("section");
        section.className = "wallet-names-section";
        section.dataset.baseRelations = "true";
        addText(section, "h4", "", "Name relationships · Base");
        addText(section, "p", "wallet-names-caption", "A Basename appears once, with every relationship returned by the indexer.");
        output.append(section);
      }
      if (payload.degraded || payload.provider === "bigname") addText(section, "p", "wallet-names-message", "Fallback source: Bigname. Ethereum ENS only.");
      const items = (Array.isArray(payload.items) ? payload.items : []).filter(item => matchesChain(item, chain));
      for (const item of items) {
        const key = nameOf(item).toLowerCase();
        if (!key) continue;
        const current = baseRelationItems.get(key) || { item, relationships: new Set() };
        current.item = { ...current.item, ...item };
        current.relationships.add(relation === "owner" ? "Owner" : "Manager");
        baseRelationItems.set(key, current);
      }
      renderBaseNameCards(section);
      if (payload.asOf) addText(section, "p", "wallet-names-asof", (relation === "owner" ? "Owner" : "Manager") + " indexer snapshot: " + JSON.stringify(payload.asOf));
      addLoadMore(relation, address, chain, payload.provider, nextCursor(payload), section, restoreButton);
      if (primaryBasenamePayload) renderBasenameProfile(primaryBasenamePayload);
      return;
    }
    const section = document.createElement("section");
    section.className = "wallet-names-section";
    addText(section, "h4", "", (relation === "owner" ? "Owner" : "Manager") + " relationships · " + chainLabel(chain));
    addText(section, "p", "wallet-names-caption", relation === "owner" ? "Names indexed as owned by this address on the selected chain." : "Names indexed as managed or controlled by this address on the selected chain.");
    if (payload.degraded || payload.provider === "bigname") addText(section, "p", "wallet-names-message", "Fallback source: Bigname. Ethereum ENS only.");
    const items = (Array.isArray(payload.items) ? payload.items : []).filter(item => matchesChain(item, chain));
    if (!items.length) addText(section, "p", "wallet-names-empty", "No Ethereum ENS names returned by this indexer result. This is not proof that the wallet has no names.");
    for (const item of items) section.append(renderNameCard(item, [relation === "owner" ? "Owner" : "Manager"]));
    addLoadMore(relation, address, chain, payload.provider, nextCursor(payload), section);
    if (payload.asOf) addText(section, "p", "wallet-names-asof", "Indexer snapshot: " + JSON.stringify(payload.asOf));
    output.append(section);
  };
  const renderBasenameToken = item => {
    const card = document.createElement("article");
    card.className = "wallet-name-card";
    addText(card, "strong", "wallet-name-title", item.name);
    const details = document.createElement("dl");
    for (const [label, value] of [["Relationship", "Indexed BaseRegistrar ERC-721 holder"], ["Token ID", item.tokenId], ["Expires", item.expiresAt], ["Expiry status", item.expiryStatus === "expired" ? "Expired (grace/release state not verified)" : item.expiryStatus === "not_expired" ? "Not expired (indexer timestamp)" : "Unknown"], ["Holder", item.holder]]) {
      if (!value) continue;
      const wrapper = document.createElement("div");
      addText(wrapper, "dt", "", label);
      addText(wrapper, "dd", "", value);
      details.append(wrapper);
    }
    card.append(details);
    return card;
  };
  const addBasenameLoadMore = (address, cursor, section, previousButton = null) => {
    if (previousButton) previousButton.remove();
    if (!cursor) return;
    const more = document.createElement("button");
    more.type = "button";
    more.className = "button secondary";
    more.textContent = "Load more Basenames";
    more.addEventListener("click", () => loadBasenameTokens(address, "base", cursor, section, more));
    section.append(more);
  };
  const renderBasenameTokens = (payload, existingSection = null, restoreButton = null) => {
    const items = Array.isArray(payload.items) ? payload.items : [];
    let relationSection = output.querySelector("[data-base-relations]");
    if (!relationSection && items.length) {
      relationSection = document.createElement("section");
      relationSection.className = "wallet-names-section";
      relationSection.dataset.baseRelations = "true";
      addText(relationSection, "h4", "", "Basenames · Base");
      addText(relationSection, "p", "wallet-names-caption", "Each name is consolidated into one card with its indexed relationships and token-holder record.");
      output.append(relationSection);
    }
    for (const item of items) {
      const key = nameOf(item).toLowerCase();
      if (!key) continue;
      const current = baseRelationItems.get(key) || { item, relationships: new Set() };
      current.item = {
        ...current.item,
        ...item,
        expires_at: current.item?.expires_at ?? item.expiresAt,
        status: current.item?.status ?? item.expiryStatus
      };
      current.relationships.add("BaseRegistrar holder");
      baseRelationItems.set(key, current);
    }
    if (relationSection) renderBaseNameCards(relationSection);
    if (primaryBasenamePayload) renderBasenameProfile(primaryBasenamePayload);

    const section = existingSection || document.createElement("section");
    if (!existingSection) {
      section.className = "wallet-names-section";
      addText(section, "h4", "", "Basenames token records · Base");
      addText(section, "p", "wallet-names-caption", "Token-holder records are consolidated into the matching name cards above to avoid duplicate Basename entries.");
      if (!items.length) addText(section, "p", "wallet-names-empty", "No Basenames token-holder records were returned by this indexer.");
      addText(section, "p", "wallet-names-disclaimer", "Source: Base Blockscout, BaseRegistrar ERC-721. Expired registrations may remain in token history during grace or release transitions. Holder is not manager authority or proof of control over every subdomain.");
      output.append(section);
    }
    addBasenameLoadMore(addressInput.value.trim(), payload.page?.nextCursor || null, section, restoreButton);
    return section;
  };
  const loadBasenameTokens = async (address, chain, cursor = null, section = null, restoreButton = null) => {
    if (chain !== "base") return;
    const params = new URLSearchParams({ address });
    if (cursor) params.set("cursor", cursor);
    if (restoreButton) { restoreButton.disabled = true; restoreButton.textContent = "Loading…"; }
    try {
      const response = await fetch("/api/wallet-basenames?" + params, { headers: { Accept: "application/json" }, cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !Array.isArray(payload.items)) throw new Error(payload?.error || "Basenames indexer unavailable.");
      if (!isCurrent(address, chain)) {
        if (restoreButton) { restoreButton.disabled = false; restoreButton.textContent = "Load more Basenames"; }
        return;
      }
      renderBasenameTokens(payload, section, restoreButton);
    } catch {
      if (!isCurrent(address, chain)) {
        if (restoreButton) { restoreButton.disabled = false; restoreButton.textContent = "Load more Basenames"; }
        return;
      }
      if (restoreButton) { restoreButton.disabled = false; restoreButton.textContent = "Retry loading Basenames"; }
      else {
        const errorSection = document.createElement("section");
        errorSection.className = "wallet-names-section";
        addText(errorSection, "h4", "", "Basenames on Base");
        addText(errorSection, "p", "wallet-names-message is-error", "The Base Blockscout Basenames indexer is temporarily unavailable.");
        output.append(errorSection);
      }
    }
  };
  const renderBasenameProfile = payload => {
    output.querySelector("[data-primary-basename]")?.remove();
    const section = document.createElement("section");
    section.className = "wallet-names-section";
    section.dataset.primaryBasename = "true";
    addText(section, "h4", "", "Primary Basename · Base");
    addText(section, "p", "wallet-names-caption", "Independent Base profile lookup.");
    if (payload?.basename?.name) {
      const name = payload.basename.name;
      addText(section, "strong", "wallet-name-title", payload.basename.displayName || name);
      const indexed = baseRelationItems.get(name.toLowerCase())?.item;
      const status = statusFor(indexed);
      addText(section, "p", "wallet-name-status" + (status ? " wallet-name-status-" + String(status).toLowerCase().replace(/[^a-z0-9]+/g, "-") : ""), "Status: " + statusLabel(status));
      if (indexed?.grace_ends_at) addText(section, "p", "wallet-names-asof", "Grace ends: " + formatDate(indexed.grace_ends_at));
      else if (status) addText(section, "p", "wallet-names-asof", "Grace end: Not supplied by the name indexer.");
      else addText(section, "p", "wallet-names-asof", "Expiry status is not available from the name indexer for this primary profile.");
      if (payload.basename.createdAt) addText(section, "p", "wallet-names-asof", "Profile created: " + payload.basename.createdAt);
      addText(section, "p", "wallet-names-disclaimer", "Source: web3.bio profile matched with /api/wallet-names index data when available. Status and grace data are indexer-reported, not an independent live contract verification.");
    } else if (payload?.status === "not_found") {
      addText(section, "p", "wallet-names-empty", "No primary Basename was returned by this profile source. This does not prove the address has no Basenames.");
    } else addText(section, "p", "wallet-names-message is-error", "Primary Basename profile lookup is temporarily unavailable.");
    output.append(section);
  };
  const loadBasenameProfile = async (address, chain) => {
    if (chain !== "base") return;
    try {
      const response = await fetch("/api/wallet-basename?address=" + encodeURIComponent(address), { headers: { Accept: "application/json" }, cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || "Basename profile unavailable.");
      if (isCurrent(address, chain)) {
        primaryBasenamePayload = payload;
        renderBasenameProfile(payload);
      }
    } catch {
      if (isCurrent(address, chain)) {
        primaryBasenamePayload = null;
        renderBasenameProfile(null);
      }
    }
  };
  const loadRelation = async (relation, address, chain, provider = "auto", cursor = null, section = null, restoreButton = null) => {
    const selectedProvider = chain === "base" ? "goldsky" : provider;
    const params = new URLSearchParams({ address, relation, page_size: "25", provider: selectedProvider });
    if (cursor) params.set("cursor", cursor);
    if (restoreButton) { restoreButton.disabled = true; restoreButton.textContent = "Loading…"; }
    try {
      const response = await fetch("/api/wallet-names?" + params, { headers: { Accept: "application/json" }, cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !Array.isArray(payload.items)) throw new Error(payload?.error || "Name indexer unavailable.");
      if (!isCurrent(address, chain)) {
        if (restoreButton) { restoreButton.disabled = false; restoreButton.textContent = "Load more"; }
        return;
      }
      if (!section) renderRelation(relation, address, chain, payload);
      else if (chain === "base") {
        renderRelation(relation, address, chain, payload, section, restoreButton);
      } else {
        const fragment = document.createDocumentFragment();
        for (const item of payload.items.filter(entry => matchesChain(entry, chain))) fragment.append(renderNameCard(item, [relation === "owner" ? "Owner" : "Manager"]));
        section.append(fragment);
        addLoadMore(relation, address, chain, provider, nextCursor(payload), section, restoreButton);
      }
    } catch (error) {
      if (!isCurrent(address, chain)) {
        if (restoreButton) { restoreButton.disabled = false; restoreButton.textContent = "Load more"; }
        return;
      }
      if (restoreButton) { restoreButton.disabled = false; restoreButton.textContent = "Retry loading"; }
      else throw error;
    }
  };
  chainSelect.addEventListener("change", () => {
    output.replaceChildren();
    addText(output, "p", "wallet-names-message", "Network changed to " + chainLabel(chainSelect.value) + ". Run the domain lookup again to load only names for this network.");
  });
  button.addEventListener("click", async () => {
    const address = addressInput.value.trim();
    const chain = chainSelect.value;
    if (!addressPattern.test(address)) {
      output.replaceChildren();
      addText(output, "p", "wallet-names-message is-error", "Enter a valid 0x EVM wallet address first.");
      addressInput.focus();
      return;
    }
    baseRelationItems.clear();
    primaryBasenamePayload = null;
    baseRelationItems.clear();
    primaryBasenamePayload = null;
    button.disabled = true;
    button.textContent = "Searching…";
    output.setAttribute("aria-busy", "true");
    output.replaceChildren();
    addText(output, "p", "wallet-names-message", "Checking " + (chain === "base" ? "Base Basenames" : "Ethereum ENS") + " relationships…");
    try {
      const jobs = [loadRelation("owner", address, chain), loadRelation("manager", address, chain)];
      if (chain === "base") jobs.push(loadBasenameProfile(address, chain), loadBasenameTokens(address, chain));
      const results = await Promise.allSettled(jobs);
      if (!isCurrent(address, chain)) return;
      output.querySelector(".wallet-names-message")?.remove();
      const failures = results.slice(0, 2).filter(result => result.status === "rejected").length;
      if (failures === 2) addText(output, "p", "wallet-names-message is-error", "The " + (chain === "base" ? "Base Basenames" : "Ethereum ENS") + " relationship indexers are temporarily unavailable.");
      else if (failures === 1) addText(output, "p", "wallet-names-message is-error", "One relationship query failed. Results are partial and do not represent a complete name inventory.");
    } finally {
      output.removeAttribute("aria-busy");
      button.disabled = false;
      button.textContent = "Find associated names";
    }
  });
})();