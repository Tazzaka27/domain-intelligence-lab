(() => {
  const input = document.querySelector("#doma-wallet-input");
  const button = document.querySelector("#doma-owned-names-submit");
  const output = document.querySelector("#doma-owned-names-result");
  if (!input || !button || !output) return;

  const PAGE_SIZE = 10;
  let requestId = 0;
  let activeAddress = "";

  const addText = (parent, tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value == null || value === "" ? "" : String(value);
    parent.append(node);
    return node;
  };

  const formatExpiry = value => {
    if (value == null || value === "") return "Not reported";
    const raw = typeof value === "number" || /^\d{9,13}$/.test(String(value).trim())
      ? Number(value) : Date.parse(String(value));
    const millis = Number.isFinite(raw) ? (raw < 1e12 ? raw * 1000 : raw) : NaN;
    if (!Number.isFinite(millis)) return "Unrecognized expiry value";
    const date = new Date(millis);
    if (Number.isNaN(date.getTime())) return "Unrecognized expiry value";
    const label = date.toISOString().slice(0, 10);
    return millis < Date.now()
      ? label + " (past timestamp; grace/release state unverified)"
      : label + " (future timestamp)";
  };

  const renderItem = item => {
    const card = document.createElement("article");
    card.className = "wallet-name-card doma-owned-name-card";
    addText(card, "strong", "wallet-name-title", item.name || "Unnamed Doma record");
    const details = document.createElement("dl");
    const values = [
      ["Expiry", formatExpiry(item.expiresAt)],
      ["Claimed by", item.claimedBy || "Not returned"],
      ["Owner filter match", item.ownerMatch === true ? "Confirmed by returned claimedBy field" : item.ownerMatch === false ? "Mismatch in returned claimedBy field" : "Not independently cross-checked"],
      ["Fractionalized", item.isFractionalized ? "Yes" : "No"],
      ["Active offers", Number.isInteger(item.activeOffersCount) ? item.activeOffersCount : "Not reported"],
      ["Transfer lock", item.transferLock === true ? "Enabled" : item.transferLock === false ? "Disabled" : "Not reported"]
    ];
    for (const [label, value] of values) {
      const wrapper = document.createElement("div");
      addText(wrapper, "dt", "", label);
      addText(wrapper, "dd", "", value);
      details.append(wrapper);
    }
    card.append(details);
    if (item.ownerMatch === false) addText(card, "p", "wallet-names-message is-error", "The source returned a claimedBy value that differs from the requested wallet. Review this record before relying on it.");
    return card;
  };

  async function loadPage(address, skip, id, previousSection = null) {
    const params = new URLSearchParams({ address, take: String(PAGE_SIZE), skip: String(skip) });
    if (previousSection) previousSection.setAttribute("aria-busy", "true");
    try {
      const response = await fetch("/api/doma-wallet-names?" + params, {
        headers: { Accept: "application/json" },
        cache: "no-store"
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.ok || !Array.isArray(payload.items) || !payload.page) {
        throw new Error(payload?.error || "Doma wallet-owned names are temporarily unavailable.");
      }
      if (id !== requestId || input.value.trim() !== address) return;

      const section = document.createElement("section");
      section.className = "wallet-names-section doma-owned-names-results";
      const page = payload.page;
      const total = Number.isInteger(page.totalCount) ? page.totalCount.toLocaleString("en-US") : "Count unavailable";
      addText(section, "h4", "", "Doma Mainnet names returned for this wallet");
      addText(section, "p", "wallet-names-caption", total + " indexed name(s) · Page " + page.currentPage + (page.totalPages ? " of " + page.totalPages : ""));
      if (!payload.items.length) {
        addText(section, "p", "wallet-names-empty", "No Doma-owned names were returned by the Subgraph for this address. This is not proof that the wallet has no names outside the indexer's coverage.");
      } else {
        for (const item of payload.items) section.append(renderItem(item));
      }

      const pagination = document.createElement("div");
      pagination.className = "doma-owned-pagination";
      if (page.hasPreviousPage) {
        const prev = document.createElement("button");
        prev.type = "button";
        prev.className = "button secondary";
        prev.textContent = "Previous";
        prev.addEventListener("click", () => loadPage(address, Math.max(0, skip - PAGE_SIZE), id, section));
        pagination.append(prev);
      }
      if (page.hasNextPage) {
        const next = document.createElement("button");
        next.type = "button";
        next.className = "button secondary";
        next.textContent = "Next";
        next.addEventListener("click", () => loadPage(address, skip + PAGE_SIZE, id, section));
        pagination.append(next);
      }
      if (pagination.childElementCount) section.append(pagination);
      addText(section, "p", "wallet-names-asof", "Source: " + payload.source + " · Checked " + new Date(payload.checkedAt).toLocaleString());
      addText(section, "p", "wallet-names-disclaimer", payload.methodology);
      if (id === requestId) output.replaceChildren(section);
    } catch (error) {
      if (id !== requestId || input.value.trim() !== address) return;
      output.replaceChildren();
      addText(output, "p", "wallet-names-message is-error", error.message || "Doma wallet-owned names are temporarily unavailable.");
    } finally {
      if (previousSection) previousSection.removeAttribute("aria-busy");
      if (id === requestId) {
        button.disabled = false;
        button.textContent = "Find Doma names";
      }
    }
  }

  button.addEventListener("click", () => {
    const address = input.value.trim();
    const id = ++requestId;
    activeAddress = address;
    button.disabled = true;
    button.textContent = "Loading…";
    output.replaceChildren();
    if (!/^0x[a-fA-F0-9]{40}$/.test(address) && !/^eip155:97477:0x[a-fA-F0-9]{40}$/.test(address)) {
      addText(output, "p", "wallet-names-message is-error", "Enter a valid 0x wallet address or Doma Mainnet CAIP-10 address.");
      button.disabled = false;
      button.textContent = "Find Doma names";
      return;
    }
    addText(output, "p", "wallet-names-message", "Loading Doma Mainnet names filtered by the Subgraph owner field…");
    loadPage(address, 0, id);
  });
})();