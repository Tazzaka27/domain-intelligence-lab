(() => {
  const addressInput = document.querySelector("#doma-wallet-input");
  const button = document.querySelector("#wallet-names-submit");
  const output = document.querySelector("#wallet-names-result");
  if (!addressInput || !button || !output) return;

  const addressPattern = /^0x[a-fA-F0-9]{40}$/;
  const addText = (parent, tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value == null || value === "" ? "" : String(value);
    parent.append(node);
    return node;
  };

  const renderNameCard = item => {
    const card = document.createElement("article");
    card.className = "wallet-name-card";
    addText(card, "strong", "wallet-name-title", item.name || item.full_name || item.label || "Unnamed indexed record");
    const details = document.createElement("dl");
    const rows = [
      ["Namespace", item.namespace || item.namespace_id],
      ["Chain ID", item.chain_id || item.chainId],
      ["Owner", item.owner || item.registrant || item.token_owner],
      ["Manager", item.manager || item.controller],
      ["Expires", item.expires_at || item.expiry_date || item.expiry]
    ];
    for (const [label, value] of rows) {
      if (value == null || value === "") continue;
      const wrapper = document.createElement("div");
      addText(wrapper, "dt", "", label);
      addText(wrapper, "dd", "", value);
      details.append(wrapper);
    }
    card.append(details);
    return card;
  };

  const nextCursor = payload => payload.page?.next_cursor || payload.page?.nextCursor || null;

  const addLoadMore = (relation, address, provider, cursor, section, previousButton = null) => {
    if (previousButton) previousButton.remove();
    if (!cursor) return;
    const more = document.createElement("button");
    more.type = "button";
    more.className = "button secondary";
    more.textContent = "Load more";
    more.addEventListener("click", () => loadRelation(relation, address, provider, cursor, section, more));
    section.append(more);
  };

  const renderRelation = (relation, address, payload) => {
    const section = document.createElement("section");
    section.className = "wallet-names-section";
    addText(section, "h4", "", relation === "owner" ? "Owner relationships" : "Manager relationships");
    addText(section, "p", "wallet-names-caption",
      relation === "owner" ? "Names indexed as owned by this address." : "Names indexed as managed or controlled by this address.");

    if (payload.degraded || payload.provider === "bigname") {
      addText(section, "p", "wallet-names-message", "Fallback source: Bigname. Ethereum ENS only; Base Basenames are not included in this result.");
    }

    const items = Array.isArray(payload.items) ? payload.items : [];
    if (!items.length) addText(section, "p", "wallet-names-empty", "No names returned in this indexer result.");
    for (const item of items) section.append(renderNameCard(item));

    addLoadMore(relation, address, payload.provider, nextCursor(payload), section);
    if (payload.asOf) addText(section, "p", "wallet-names-asof", "Indexer snapshot: " + JSON.stringify(payload.asOf));
    output.append(section);
  };

  const renderBasenameToken = item => {
    const card = document.createElement("article");
    card.className = "wallet-name-card";
    addText(card, "strong", "wallet-name-title", item.name);
    const details = document.createElement("dl");
    for (const [label, value] of [
      ["Relationship", "Indexed BaseRegistrar ERC-721 holder"],
      ["Token ID", item.tokenId],
      ["Expires", item.expiresAt],
      ["Expiry status", item.expiryStatus === "expired" ? "Expired (grace/release state not verified)" : item.expiryStatus === "not_expired" ? "Not expired (indexer timestamp)" : "Unknown"],
      ["Holder", item.holder]
    ]) {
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
    more.addEventListener("click", () => loadBasenameTokens(address, cursor, section, more));
    section.append(more);
  };

  const renderBasenameTokens = (address, payload) => {
    const section = document.createElement("section");
    section.className = "wallet-names-section";
    addText(section, "h4", "", "Basenames token records on Base");
    addText(section, "p", "wallet-names-caption",
      "ERC-721 token-holder records from Base Blockscout. This is separate from primary profile and manager relationships.");
    const items = Array.isArray(payload.items) ? payload.items : [];
    if (!items.length) {
      addText(section, "p", "wallet-names-empty",
        "No Basenames token-holder records were returned by this indexer. This is not proof that the wallet has no Basenames.");
    }
    for (const item of items) section.append(renderBasenameToken(item));
    addBasenameLoadMore(address, payload.page?.nextCursor || null, section);
    addText(section, "p", "wallet-names-disclaimer",
      "Source: Base Blockscout, BaseRegistrar ERC-721. Expired registrations may remain in token history during grace or release transitions. Holder is not manager authority or proof of control over every subdomain.");
    output.append(section);
  };

  const loadBasenameTokens = async (address, cursor = null, section = null, buttonToRestore = null) => {
    const params = new URLSearchParams({ address });
    if (cursor) params.set("cursor", cursor);
    if (buttonToRestore) {
      buttonToRestore.disabled = true;
      buttonToRestore.textContent = "Loading…";
    }
    try {
      const response = await fetch("/api/wallet-basenames?" + params.toString(), {
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !Array.isArray(payload.items)) {
        throw new Error(payload?.error || "Basenames indexer unavailable.");
      }
      if (addressInput.value.trim() !== address) {
        if (buttonToRestore) { buttonToRestore.disabled = false; buttonToRestore.textContent = "Load more Basenames"; }
        return;
      }
      if (!section) {
        renderBasenameTokens(address, payload);
      } else {
        const fragment = document.createDocumentFragment();
        for (const item of payload.items) fragment.append(renderBasenameToken(item));
        section.append(fragment);
        addBasenameLoadMore(address, payload.page?.nextCursor || null, section, buttonToRestore);
      }
    } catch {
      if (addressInput.value.trim() !== address) {
        if (buttonToRestore) { buttonToRestore.disabled = false; buttonToRestore.textContent = "Load more Basenames"; }
        return;
      }
      if (buttonToRestore) {
        buttonToRestore.disabled = false;
        buttonToRestore.textContent = "Retry loading Basenames";
      } else {
        const sectionError = document.createElement("section");
        sectionError.className = "wallet-names-section";
        addText(sectionError, "h4", "", "Basenames held on Base");
        addText(sectionError, "p", "wallet-names-message is-error",
          "The Base Blockscout Basenames indexer is temporarily unavailable.");
        output.append(sectionError);
      }
    }
  };

  const renderBasenameProfile = payload => {
    const section = document.createElement("section");
    section.className = "wallet-names-section";
    addText(section, "h4", "", "Primary Basename");
    addText(section, "p", "wallet-names-caption", "Independent Base profile lookup.");
    if (payload?.basename?.name) {
      addText(section, "strong", "wallet-name-title", payload.basename.displayName || payload.basename.name);
      if (payload.basename.createdAt) {
        addText(section, "p", "wallet-names-asof", "Profile created: " + payload.basename.createdAt);
      }
      addText(section, "p", "wallet-names-disclaimer",
        "Source: web3.bio. Provider-reported primary profile only; not a complete Basenames inventory or an onchain ownership proof.");
    } else if (payload?.status === "not_found") {
      addText(section, "p", "wallet-names-empty",
        "No primary Basename was returned by this profile source. This does not prove the address has no Basenames.");
    } else {
      addText(section, "p", "wallet-names-message is-error",
        "Primary Basename profile lookup is temporarily unavailable.");
    }
    output.append(section);
  };

  const loadBasenameProfile = async address => {
    try {
      const response = await fetch("/api/wallet-basename?address=" + encodeURIComponent(address), {
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || "Basename profile unavailable.");
      if (addressInput.value.trim() !== address) return;
      renderBasenameProfile(payload);
    } catch {
      if (addressInput.value.trim() !== address) return;
      renderBasenameProfile(null);
    }
  };

  const loadRelation = async (relation, address, provider = "auto", cursor = null, section = null, buttonToRestore = null) => {
    const params = new URLSearchParams({ address, relation, page_size: "25", provider });
    if (cursor) params.set("cursor", cursor);
    if (buttonToRestore) {
      buttonToRestore.disabled = true;
      buttonToRestore.textContent = "Loading…";
    }
    try {
      const response = await fetch("/api/wallet-names?" + params.toString(), {
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !Array.isArray(payload.items)) {
        throw new Error(payload?.error || "Name indexer unavailable.");
      }
      if (addressInput.value.trim() !== address) {
        if (buttonToRestore) { buttonToRestore.disabled = false; buttonToRestore.textContent = "Load more"; }
        return;
      }

      if (!section) {
        renderRelation(relation, address, payload);
      } else {
        const fragment = document.createDocumentFragment();
        for (const item of payload.items) fragment.append(renderNameCard(item));
        section.append(fragment);
        addLoadMore(relation, address, provider, nextCursor(payload), section, buttonToRestore);
      }
    } catch (error) {
      if (addressInput.value.trim() !== address) {
        if (buttonToRestore) { buttonToRestore.disabled = false; buttonToRestore.textContent = "Load more"; }
        return;
      }
      if (buttonToRestore) {
        buttonToRestore.disabled = false;
        buttonToRestore.textContent = "Retry loading";
      }
      throw error;
    }
  };

  button.addEventListener("click", async () => {
    const address = addressInput.value.trim();
    if (!addressPattern.test(address)) {
      output.replaceChildren();
      addText(output, "p", "wallet-names-message is-error", "Enter a valid 0x EVM wallet address first.");
      addressInput.focus();
      return;
    }

    button.disabled = true;
    button.textContent = "Searching…";
    output.setAttribute("aria-busy", "true");
    output.replaceChildren();
    addText(output, "p", "wallet-names-message", "Checking indexed ENS relationships and the primary Base profile…");
    try {
      const results = await Promise.allSettled([
        loadRelation("owner", address),
        loadRelation("manager", address),
        loadBasenameProfile(address),
        loadBasenameTokens(address)
      ]);
      output.querySelector(".wallet-names-message")?.remove();
      if (addressInput.value.trim() !== address) {
        output.replaceChildren();
        addText(output, "p", "wallet-names-message", "The wallet address changed while results were loading. Run the lookup again for the current address.");
        return;
      }
      const failures = results.slice(0, 2).filter(result => result.status === "rejected").length;
      if (failures === 2) {
        addText(output, "p", "wallet-names-message is-error", "The ENS relationship indexers are temporarily unavailable. Primary profile and Basenames token results, if present, are separate data sources.");
      } else if (failures === 1) {
        addText(output, "p", "wallet-names-message is-error", "One relationship query failed. Results are partial and do not represent a complete name inventory.");
      }
    } finally {
      output.removeAttribute("aria-busy");
      button.disabled = false;
      button.textContent = "Find associated names";
    }
  });
})();
