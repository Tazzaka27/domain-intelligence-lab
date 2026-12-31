(() => {
  const search = document.getElementById("tld-directory-search");
  const typeFilter = document.getElementById("tld-directory-type");
  const count = document.getElementById("tld-directory-count");
  const cards = [...document.querySelectorAll(".tld-card[data-tld-name]")];
  const groups = [...document.querySelectorAll(".tld-directory-group")];
  const alphaButtons = [...document.querySelectorAll("[data-open-letter]")];

  if (search && typeFilter && count) {
    const update = () => {
      const term = search.value.trim().toLowerCase().replace(/^\./, "");
      const type = typeFilter.value;
      let visible = 0;
      for (const card of cards) {
        const match = (!term || card.dataset.tldName.includes(term) || card.dataset.tldManager.toLowerCase().includes(term)) &&
          (type === "all" || card.dataset.tldType === type);
        card.hidden = !match;
        if (match) visible += 1;
      }
      for (const group of groups) {
        const matches = group.querySelectorAll(".tld-card:not([hidden])").length;
        group.hidden = matches === 0;
        group.open = matches > 0 && (Boolean(term) || type !== "all");
        const summary = group.querySelector(".tld-directory-summary-count");
        if (summary) summary.textContent = matches.toLocaleString() + " TLD" + (matches === 1 ? "" : "s");
      }
      for (const button of alphaButtons) {
        const group = document.getElementById("tld-letter-" + button.dataset.openLetter);
        button.disabled = !group || group.hidden;
        button.setAttribute("aria-expanded", String(Boolean(group?.open)));
      }
      count.textContent = "Showing " + visible.toLocaleString() + " of " + cards.length.toLocaleString() + " active TLDs";
    };

    search.addEventListener("input", update);
    typeFilter.addEventListener("change", update);
    for (const group of groups) {
      group.addEventListener("toggle", () => {
        const button = alphaButtons.find(item => item.dataset.openLetter === group.id.replace("tld-letter-", ""));
        if (button) button.setAttribute("aria-expanded", String(group.open));
      });
    }
    for (const button of alphaButtons) {
      button.addEventListener("click", () => {
        const group = document.getElementById("tld-letter-" + button.dataset.openLetter);
        if (!group || group.hidden) return;
        for (const candidate of groups) candidate.open = candidate === group;
        for (const item of alphaButtons) item.setAttribute("aria-expanded", String(item === button));
        group.querySelector("summary")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    update();
  }

  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    const value = button.dataset.copy || "";
    if (!value) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const field = document.createElement("textarea");
        field.value = value;
        field.setAttribute("readonly", "");
        field.style.position = "absolute";
        field.style.left = "-9999px";
        document.body.append(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Clipboard unavailable");
      }
      const previous = button.textContent;
      button.textContent = "Copied";
      button.setAttribute("aria-label", "Copied to clipboard");
      window.setTimeout(() => { button.textContent = previous; button.removeAttribute("aria-label"); }, 1600);
    } catch {
      button.textContent = "Copy unavailable";
    }
  });
})();
