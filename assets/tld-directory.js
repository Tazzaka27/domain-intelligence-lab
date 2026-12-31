(() => {
  const search = document.getElementById("tld-directory-search");
  const typeFilter = document.getElementById("tld-directory-type");
  const count = document.getElementById("tld-directory-count");
  if (search && typeFilter && count) {
    const cards = [...document.querySelectorAll(".tld-card[data-tld-name]")];
    const groups = [...document.querySelectorAll(".tld-directory-group")];
    const update = () => {
      const term = search.value.trim().toLowerCase().replace(/^\./, "");
      const type = typeFilter.value;
      let visible = 0;
      for (const card of cards) {
        const match = (!term || card.dataset.tldName.includes(term) || card.dataset.tldManager.toLowerCase().includes(term)) && (type === "all" || card.dataset.tldType === type);
        card.hidden = !match;
        if (match) visible += 1;
      }
      for (const group of groups) group.hidden = !group.querySelector(".tld-card:not([hidden])");
      count.textContent = "Showing " + visible.toLocaleString() + " of " + cards.length.toLocaleString() + " active TLDs";
    };
    search.addEventListener("input", update);
    typeFilter.addEventListener("change", update);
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
