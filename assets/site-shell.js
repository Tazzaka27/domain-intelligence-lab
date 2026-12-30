/* Shared navigation and responsive menu behavior for every DomainScope page. */
(() => {
  const links = [
    ["/market.html", "Market"],
    ["/domain-report.html", "Domain Tools"],
    ["/doma.html", "Wallet Explorer"],
    ["/agent-hub.html", "Agents"]
  ];
  const domainToolPaths = new Set([
    "/domain-report.html", "/rdap.html", "/tlds.html", "/network-pulse.html",
    "/knowledge.html", "/docs.html", "/domain-research-guide.html",
    "/doma-domain-index.html", "/iana-tld-faq.html"
  ]);
  const footerLinks = [
    ["/domain-report.html", "Domain Report"],
    ["/rdap.html", "RDAP Lookup"],
    ["/tlds.html", "TLD Explorer"],
    ["/network-pulse.html", "Network Pulse"],
    ["/knowledge.html", "Knowledge"],
    ["/docs.html", "Docs"],
    ["/about.html", "About"],
    ["/streak.html", "Research streak"],
    ["/privacy.html", "Privacy"],
    ["/security.html", "Security"]
  ];

  document.querySelectorAll(".site-header").forEach(header => {
    const nav = header.querySelector(".main-nav");
    if (!nav) return;
    const path = location.pathname;
    const current = path === "/market.html" || path.startsWith("/market/")
      ? "/market.html"
      : path === "/doma.html" ? "/doma.html"
        : path === "/agent-hub.html" ? "/agent-hub.html"
          : domainToolPaths.has(path) || path.startsWith("/tld/") ? "/domain-report.html" : "";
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

  document.querySelectorAll(".site-footer").forEach(footer => {
    let nav = footer.querySelector(".ds-footer-links");
    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "ds-footer-links";
      nav.setAttribute("aria-label", "Footer");
      footer.appendChild(nav);
    }
    const existing = new Set([...nav.querySelectorAll("a")].map(link => link.getAttribute("href")));
    for (const [href, label] of footerLinks) {
      if (existing.has(href)) continue;
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      nav.appendChild(link);
    }
  });

  document.querySelectorAll("#year").forEach(node => {
    node.textContent = String(new Date().getFullYear());
  });
})();
