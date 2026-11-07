import { getUser, isLoggedIn, logout } from "./auth.js";
import { cartCount, onCartChange } from "./cart.js";
import "./toast.js"; // shows messages queued before a redirect

const BRAND = "App";

// At this width the bar is horizontal; below it, links live in a slide-in drawer.
const DESKTOP_QUERY = "(min-width: 48rem)";

const LINK = {
  menu: { label: "Menu", href: "menu.html" },
  cart: { label: "Cart", href: "cart.html", badge: true },
  orders: { label: "My orders", href: "orders.html" },
  profile: { label: "Profile", href: "profile.html" },
  kitchen: { label: "Kitchen", href: "kitchen.html" },
  admin: { label: "Admin", href: "admin.html" },
  login: { label: "Login", href: "login.html" },
  register: { label: "Register", href: "register.html" },
};

// role: null for guests, otherwise "customer" | "staff" | "admin".
// name: shown (as plain text) before Logout when known.
export function navItemsFor(role, name) {
  if (!role) return [LINK.menu, LINK.login, LINK.register];

  const items = [LINK.menu, LINK.cart, LINK.orders, LINK.profile];
  if (role === "staff" || role === "admin") items.push(LINK.kitchen);
  if (role === "admin") items.push(LINK.admin);
  if (name) items.push({ label: name, kind: "user" });
  items.push({ label: "Logout", action: "logout" });
  return items;
}

function currentRole() {
  if (!isLoggedIn()) return null;
  return String(getUser()?.role || "customer").toLowerCase();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const HAMBURGER =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';

let hostSelector = "#site-nav";
let listening = false;
let badge = null; // count inside the Cart link
let toggleBadge = null; // count on the menu button, so it shows while the drawer is closed
const drawer = { nav: null, toggle: null, backdrop: null, open: false };

// ---- cart count ----------------------------------------------------------------

function updateBadge() {
  const count = cartCount();
  const text = count > 99 ? "99+" : String(count);
  if (badge) {
    badge.textContent = text;
    badge.hidden = count === 0;
    badge.setAttribute("aria-label", `${count} ${count === 1 ? "item" : "items"} in cart`);
  }
  if (toggleBadge) {
    toggleBadge.textContent = text;
    toggleBadge.hidden = count === 0;
    toggleBadge.setAttribute("aria-hidden", "true"); // the Cart link inside announces it
  }
}

// ---- the drawer ------------------------------------------------------------------

const isDesktop = () => (window.matchMedia ? window.matchMedia(DESKTOP_QUERY).matches : true);

function setOpen(open, { returnFocus = true } = {}) {
  const { nav, toggle, backdrop } = drawer;
  if (!nav) return;

  const wasOpen = drawer.open;
  drawer.open = open && !isDesktop();

  nav.classList.toggle("is-open", drawer.open);
  backdrop.hidden = !drawer.open;
  toggle.setAttribute("aria-expanded", String(drawer.open));
  toggle.setAttribute("aria-label", drawer.open ? "Close navigation" : "Open navigation");
  document.documentElement.classList.toggle("nav-open", drawer.open); // stops the page scrolling behind it
  nav.inert = !isDesktop() && !drawer.open; // closed drawer: links can't be tabbed to

  if (drawer.open) nav.querySelector(".nav__link")?.focus();
  else if (wasOpen && returnFocus) toggle.focus();
}

function onKeydown(event) {
  if (!drawer.open) return;

  if (event.key === "Escape") {
    event.preventDefault();
    setOpen(false);
    return;
  }

  if (event.key === "Tab") {
    // keep keyboard focus inside the open drawer
    const items = [...drawer.nav.querySelectorAll("a[href], button:not([disabled])")];
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

// ---- the bar ----------------------------------------------------------------------

function renderNav() {
  const host = document.querySelector(hostSelector);
  if (!host) return;

  const page = window.location.pathname.split("/").pop() || "index.html";
  const role = currentRole();

  const brand = el("a", "nav__brand", BRAND);
  brand.href = LINK.menu.href;

  // menu button (small screens only)
  const toggle = el("button", "nav__toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", "nav-panel");
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Open navigation");
  toggle.innerHTML = HAMBURGER; // static markup, no user data
  toggleBadge = null;
  if (role) {
    toggleBadge = el("span", "badge nav__toggle-badge");
    toggle.append(toggleBadge);
  }

  const backdrop = el("div", "nav-backdrop");
  backdrop.hidden = true;

  // links
  const list = el("ul", "nav__list");
  badge = null;

  for (const item of navItemsFor(role, getUser()?.name)) {
    const li = el("li");

    if (item.kind === "user") {
      const name = el("span", "nav__user", item.label);
      name.title = item.label;
      li.append(name);
    } else if (item.action === "logout") {
      const button = el("button", "nav__link nav__link--button", item.label);
      button.type = "button";
      button.addEventListener("click", logout);
      li.append(button);
    } else {
      const link = el("a", "nav__link", item.label);
      link.href = item.href;
      if (item.href === page) link.setAttribute("aria-current", "page");
      if (item.badge) {
        badge = el("span", "badge");
        link.append(badge);
      }
      li.append(link);
    }
    list.append(li);
  }

  const close = el("button", "nav__close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close navigation");

  const nav = el("nav", "nav");
  nav.id = "nav-panel";
  nav.setAttribute("aria-label", "Main");
  nav.append(close, list);

  toggle.addEventListener("click", () => setOpen(!drawer.open));
  close.addEventListener("click", () => setOpen(false));
  backdrop.addEventListener("click", () => setOpen(false));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false, { returnFocus: false });
  });

  host.replaceChildren(brand, toggle, backdrop, nav);

  Object.assign(drawer, { nav, toggle, backdrop, open: false });
  setOpen(false, { returnFocus: false });
  updateBadge();
}

// "Skip to main content": the first thing a keyboard user can reach.
function ensureSkipLink() {
  if (document.querySelector(".skip-link")) return;
  const main = document.querySelector("main");
  if (!main) return;

  main.id ||= "main";
  main.tabIndex = -1;

  const link = el("a", "skip-link", "Skip to main content");
  link.href = `#${main.id}`;
  link.addEventListener("click", (event) => {
    event.preventDefault(); // no #main in the URL (pages use the hash for tabs)
    main.focus();
  });
  document.body.prepend(link);
}

export function mountNav(selector = "#site-nav") {
  hostSelector = selector;
  renderNav();
  ensureSkipLink();

  if (!listening) {
    listening = true;
    onCartChange(updateBadge);
    document.addEventListener("keydown", onKeydown);
    // crossing the breakpoint (rotating a tablet, resizing): close the drawer, fix `inert`
    window.matchMedia?.(DESKTOP_QUERY).addEventListener?.("change", () => setOpen(false, { returnFocus: false }));
  }
}

// Re-draw the bar, e.g. after the stored user (name, role) changed.
export function refreshNav() {
  renderNav();
}
