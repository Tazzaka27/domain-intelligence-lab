/* Shared responsive menu behavior only. Header and footer markup live in each HTML page. */
(() => {
  document.querySelectorAll(".site-header").forEach(header => {
    const nav = header.querySelector(".main-nav");
    if (!nav || header.querySelector(".ds-mobile-menu-button")) return;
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
