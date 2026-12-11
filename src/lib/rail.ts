// The public pages' rail (landing, privacy, terms): the current page is a collapsible category
// over its sections, as in the docs sidebar. On wide screens, clicking it (the page you're on)
// folds the list away or opens it again. Narrow screens have no list, so there it is a plain link.
export function setupRailToggle() {
  const toggle = document.querySelector<HTMLAnchorElement>("[data-rail-toggle]");
  if (!toggle) return;
  const wide = window.matchMedia("(min-width: 1024px)");
  const item = toggle.closest("li")!;
  const sync = () => {
    if (wide.matches) {
      toggle.setAttribute("aria-controls", "rail-contents");
      toggle.setAttribute("aria-expanded", String(!item.classList.contains("rail-collapsed")));
    } else {
      toggle.removeAttribute("aria-controls");
      toggle.removeAttribute("aria-expanded");
    }
  };
  sync();
  wide.addEventListener("change", sync);
  toggle.addEventListener("click", (e) => {
    if (!wide.matches) return;
    e.preventDefault();
    item.classList.toggle("rail-collapsed");
    sync();
  });
}

/** Marks a rail section link as the one being read, like the console sidebar's active item. */
export function markRailLink(links: HTMLAnchorElement[], active: HTMLAnchorElement | undefined) {
  for (const a of links) {
    const on = a === active;
    a.classList.toggle("rail-active", on);
    if (on) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
}
