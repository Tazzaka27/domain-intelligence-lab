/* Shared navigation and responsive menu behavior for every DomainScope page. */
(() => {
  const links = [
    ["/doma.html", "Wallet Explorer"],
    ["/domain-report.html", "Domain Intelligence"],
    ["/rdap.html", "RDAP Lookup"],
    ["/tlds.html", "TLD Explorer"],
    ["/network-pulse.html", "Network Pulse"],
    ["/agent-hub.html", "Agent Hub"],
    ["/knowledge.html", "Knowledge"],
    ["/docs.html", "Docs"]
  ];
  document.querySelectorAll(".site-header").forEach(header => {
    const nav = header.querySelector(".main-nav");
    if (!nav) return;
    const current = nav.querySelector('[aria-current="page"]')?.getAttribute("href") ||
      (links.find(([href]) => href === location.pathname)?.[0] || "");
    nav.innerHTML = links.map(([href, label]) =>
      '<a href="' + href + '"' + (href === current ? ' aria-current="page"' : '') + '>' + label + '</a>'
    ).join("");
    if (header.querySelector(".ds-mobile-menu-button")) return;
    const button = document.createElement("button");
    button.className = "ds-mobile-menu-button";
    button.type = "button";
    button.textContent = "☰ Menu";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Open site navigation");
    button.addEventListener("click", () => {
      const open = header.classList.toggle("ds-mobile-nav-open");
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute("aria-label", open ? "Close site navigation" : "Open site navigation");
      button.textContent = open ? "× Close" : "☰ Menu";
    });
    nav.addEventListener("click", event => {
      if (!event.target.closest("a")) return;
      header.classList.remove("ds-mobile-nav-open");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-label", "Open site navigation");
      button.textContent = "☰ Menu";
    });
    nav.parentNode.insertBefore(button, nav);
  });
  document.querySelectorAll("#year").forEach(node => {
    node.textContent = String(new Date().getFullYear());
  });
})();
