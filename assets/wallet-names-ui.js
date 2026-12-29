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

  const renderRelation = (relation, payload) => {
    const section = document.createElement("section");
    section.className = "wallet-names-section";
    addText(section, "h4", "", relation === "owner" ? "Owner relationships" : "Manager relationships");
    addText(section, "p", "wallet-names-caption",
      relation === "owner" ? "Names indexed as owned by this address." : "Names indexed as managed or controlled by this address.");

    const items = Array.isArray(payload.items) ? payload.items : [];
    if (!items.length) addText(section, "p", "wallet-names-empty", "No names returned in this indexer result.");

    for (const item of items) {
      const card = document.createElement("article");
      card.className = "wallet-name-card";
      addText(card, "strong", "wallet-name-title", item.name || item.full_name || item.label || "Unnamed indexed record");
      const meta = document.createElement("dl");
      const rows = [
        ["Namespace", item.namespace || item.namespace_id],
        ["Chain ID", item.chain_id || item.chainId],
        ["Owner", item.owner || item.registrant || item.token_owner],
        ["Manager", item.manager || item.controller],
        ["Expires", item.expiry_date || item.expires_at || item.expiry]
      ];
      for (const [label, value] of rows) {
        if (value == null || value === "") continue;
        const wrapper = document.createElement("div");
        addText(wrapper, "dt", "", label);
        addText(wrapper, "dd", "", value);
        meta.append(wrapper);
      }
      card.append(meta);
      section.append(card);
    }

    const page = payload.page || {};
    const cursor = page.next_cursor || page.nextCursor || null;
    if (cursor) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "button secondary";
      more.textContent = "Load more";
      more.addEventListener("click", () => loadRelation(relation, cursor, section, more));
      section.append(more);
    }
    if (payload.asOf) addText(section, "p", "wallet-names-asof", "Indexer snapshot: " + JSON.stringify(payload.asOf));
    output.append(section);
  };

  const loadRelation = async (relation, cursor = null, section = null, buttonToRestore = null) => {
    const address = addressInput.value.trim();
    const params = new URLSearchParams({ address, relation, page_size: "25" });
    if (cursor) params.set("cursor", cursor);
    if (buttonToRestore) {
      buttonToRestore.disabled = true;
      buttonToRestore.textContent = "Loading…";
    }
    try {
      const response = await fetch("/api/wallet-names?" + params.toString(), {
        headers: { Accept: "application/json" }, cache: "no-store"
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || "Name indexer unavailable.");
      if (!section) renderRelation(relation, payload);
      else {
        const items = Array.isArray(payload.items) ? payload.items : [];
        const oldButton = buttonToRestore;
        const meta = section.querySelector("dl");
        const fragment = document.createDocumentFragment();
        for (const item of items) {
          const card = document.createElement("article");
          card.className = "wallet-name-card";
          addText(card, "strong", "wallet-name-title", item.name || item.full_name || item.label || "Unnamed indexed record");
          const details = document.createElement("dl");
          for (const [label, value] of [
            ["Namespace", item.namespace || item.namespace_id],
            ["Chain ID", item.chain_id || item.chainId],
            ["Owner", item.owner || item.registrant || item.token_owner],
            ["Manager", item.manager || item.controller],
            ["Expires", item.expiry_date || item.expires_at || item.expiry]
          ]) {
            if (value == null || value === "") continue;
            const wrapper = document.createElement("div");
            addText(wrapper, "dt", "", label);
            addText(wrapper, "dd", "", value);
            details.append(wrapper);
          }
          card.append(details);
          fragment.append(card);
        }
        oldButton.remove();
        section.append(fragment);
        const next = payload.page?.next_cursor || payload.page?.nextCursor;
        if (next) {
          const more = document.createElement("button");
          more.type = "button";
          more.className = "button secondary";
          more.textContent = "Load more";
          more.addEventListener("click", () => loadRelation(relation, next, section, more));
          section.append(more);
        }
      }
    } catch (error) {
      if (buttonToRestore) {
        buttonToRestore.disabled = false;
        buttonToRestore.textContent = "Retry loading";
      } else {
        const p = addText(output, "p", "wallet-names-message is-error", relation + ": " + (error.message || "Lookup unavailable."));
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
    output.replaceChildren();
    addText(output, "p", "wallet-names-message", "Checking indexed owner and manager relationships on Ethereum and Base…");
    try {
      const results = await Promise.allSettled([
        loadRelation("owner"),
        loadRelation("manager")
      ]);
      output.querySelector(".wallet-names-message")?.remove();
      const failures = results.filter(result => result.status === "rejected");
      if (failures.length === 2) {
        output.replaceChildren();
        addText(output, "p", "wallet-names-message is-error", "The name indexer is temporarily unavailable. No conclusion about name ownership can be made.");
      } else if (failures.length) {
        addText(output, "p", "wallet-names-message is-error", "One relationship query failed. Results are partial and do not represent a complete name inventory.");
      }
    } finally {
      button.disabled = false;
      button.textContent = "Find associated names";
    }
  });
})();
