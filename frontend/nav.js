import { getUser, isLoggedIn, logout } from "./auth.js";
import { cartCount, onCartChange } from "./cart.js";

const BRAND = "App";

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

let hostSelector = "#site-nav";
let badge = null;
let listening = false;

function updateBadge() {
  if (!badge) return;
  const count = cartCount();
  badge.textContent = count > 99 ? "99+" : String(count);
  badge.hidden = count === 0;
  badge.setAttribute("aria-label", `${count} ${count === 1 ? "item" : "items"} in cart`);
}

function renderNav() {
  const host = document.querySelector(hostSelector);
  if (!host) return;

  const page = window.location.pathname.split("/").pop() || "index.html";

  const brand = el("a", "nav__brand", BRAND);
  brand.href = LINK.menu.href;

  const list = el("ul", "nav__list");
  badge = null;

  for (const item of navItemsFor(currentRole(), getUser()?.name)) {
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

  const nav = el("nav", "nav");
  nav.setAttribute("aria-label", "Main");
  nav.append(list);
  host.replaceChildren(brand, nav);

  updateBadge();
}

export function mountNav(selector = "#site-nav") {
  hostSelector = selector;
  renderNav();
  if (!listening) {
    listening = true;
    onCartChange(updateBadge);
  }
}

// Re-draw the bar, e.g. after the stored user (name, role) changed.
export function refreshNav() {
  renderNav();
}
