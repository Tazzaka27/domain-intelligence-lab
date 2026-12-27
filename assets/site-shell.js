(() => {
  const header = document.querySelector(".site-header");
  if (!header) return;

  const links = [
    ["/doma.html", "Wallet Explorer"],
    ["/domain-report.html", "Domain Intelligence"],
    ["/tlds.html", "TLD Explorer"],
    ["/network-pulse.html", "Network Pulse"],
    ["/agent-hub.html", "Agent Hub"],
    ["/knowledge.html", "Knowledge"],
    ["/docs.html", "Docs"],
    ["/about.html", "About"]
  ];
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  let nav = header.querySelector(".main-nav");
  if (!nav) {
    nav = document.createElement("nav");
    nav.className = "main-nav";
    const brand = header.querySelector(".brand");
    if (brand) brand.insertAdjacentElement("afterend", nav);
    else header.prepend(nav);
  }

  nav.replaceChildren(...links.map(([href, label]) => {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (path === href || (path === "/research.html" && href === "/domain-report.html")) {
      link.setAttribute("aria-current", "page");
    }
    return link;
  }));

  let menuButton = header.querySelector(".ds-mobile-menu-button");
  if (!menuButton) {
    menuButton = document.createElement("button");
    menuButton.className = "ds-mobile-menu-button";
    menuButton.type = "button";
    menuButton.textContent = "☰ Menu";
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Open site navigation");
    nav.parentNode.insertBefore(menuButton, nav);
  }
  if (!menuButton.dataset.shellBound) {
    menuButton.dataset.shellBound = "true";
    menuButton.addEventListener("click", () => {
      const open = header.classList.toggle("ds-mobile-nav-open");
      menuButton.setAttribute("aria-expanded", String(open));
      menuButton.textContent = open ? "× Close" : "☰ Menu";
    });
  }
  if (!nav.dataset.shellBound) {
    nav.dataset.shellBound = "true";
    nav.addEventListener("click", event => {
      if (!event.target.closest("a")) return;
      header.classList.remove("ds-mobile-nav-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.textContent = "☰ Menu";
    });
  }

  let action = header.querySelector(".header-link");
  if (!action) {
    action = document.createElement("a");
    header.append(action);
  }
  action.className = "header-link";
  action.href = "/docs.html";
  action.textContent = "Documentation ↗";

  const footer = document.querySelector(".site-footer, .about-footer, footer");
  if (footer) {
    let footerNav = footer.querySelector(".ds-footer-nav, nav[aria-label=\"Footer\"]");
    if (!footerNav) {
      footerNav = document.createElement("nav");
      footerNav.className = "ds-footer-nav";
      footerNav.setAttribute("aria-label", "Footer");
      footer.appendChild(footerNav);
    }
    footerNav.classList.add("ds-footer-nav");
    const footerLinks = [
      ["/domain-report.html", "Domain Intelligence"],
      ["/doma.html", "Wallet Explorer"],
      ["/docs.html", "Docs"],
      ["/about.html", "About"],
      ["/streak.html", "Research streak"],
      ["/privacy.html", "Privacy"],
      ["/security.html", "Security"]
    ];
    footerNav.replaceChildren(...footerLinks.map(([href, label]) => {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      return link;
    }));
  }
})();