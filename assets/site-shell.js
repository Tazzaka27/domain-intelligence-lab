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

  let action = header.querySelector(".header-link");
  if (!action) {
    action = document.createElement("a");
    header.append(action);
  }
  action.className = "header-link";
  action.href = "/docs.html";
  action.textContent = "Documentation ↗";
})();