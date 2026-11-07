import { request, API_BASE } from "./api.js";
import { addToCart as addToCartRequest } from "./cart.js";
import { formatMoney } from "./format.js";
import { mountNav } from "./nav.js";
import { setStatus } from "./ui.js";
import { toast } from "./toast.js";

mountNav();

const PAGE_SIZE = 12;
const SEARCH_DELAY_MS = 300;

const grid = document.getElementById("menu-grid");
const statusEl = document.getElementById("menu-status");
const errorBox = document.getElementById("menu-error");
const errorText = document.getElementById("menu-error-text");
const moreBtn = document.getElementById("load-more");
const searchInput = document.getElementById("search");
const availableToggle = document.getElementById("available-only");
const tabs = document.querySelectorAll("#category-tabs .tab");
const cartStatus = document.getElementById("cart-status");
const emptyEl = document.getElementById("menu-empty");
const emptyTitle = document.getElementById("menu-empty-title");
const emptyText = document.getElementById("menu-empty-text");

const state = {
  category: "",
  search: "",
  availableOnly: false,
  offset: 0,
  loading: false,
  hasMore: false,
};

let controller = null; // cancels the in-flight request when filters change
let requestId = 0; // ignores responses from superseded requests

const PLACEHOLDER_SVG = `
  <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor"
       stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2"></rect>
    <circle cx="9" cy="10" r="1.75"></circle>
    <path d="M21 16l-5-5-8 9"></path>
  </svg>`;

// ---- API ------------------------------------------------------------------

// The one place that maps UI state to the /menu query string.
function buildQuery() {
  return {
    category: state.category || undefined,
    search: state.search || undefined,
    available_only: state.availableOnly ? "true" : undefined,
    limit: PAGE_SIZE,
    offset: state.offset,
  };
}

// Accepts a plain array or { items, total }.
function unpack(data) {
  const raw = Array.isArray(data) ? data : data?.items ?? [];
  const total = Array.isArray(data) ? null : data?.total ?? null;
  return { items: raw.map(normalizeItem), total };
}

// The one place that maps the API item shape to what the cards use.
function normalizeItem(item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    imageUrl: item.image_url,
    available: item.is_available ?? item.available ?? true,
    rating: item.average_rating ?? item.avg_rating ?? null,
    reviews: item.review_count ?? item.reviews_count ?? 0,
  };
}

// ---- Rendering ------------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function imageSrc(url) {
  return url.startsWith("/") ? API_BASE + url : url;
}

function placeholder() {
  const box = el("div", "card__placeholder");
  box.innerHTML = PLACEHOLDER_SVG; // static markup, no user data
  return box;
}

function itemUrl(item) {
  return `item.html?id=${encodeURIComponent(item.id)}`;
}

function renderImage(item) {
  const wrap = el("a", "card__media");
  wrap.href = itemUrl(item);
  wrap.tabIndex = -1; // the title link is the keyboard target
  wrap.setAttribute("aria-hidden", "true");
  if (!item.imageUrl) {
    wrap.append(placeholder());
    return wrap;
  }
  const img = el("img", "card__image");
  img.src = imageSrc(item.imageUrl);
  img.alt = item.name;
  img.loading = "lazy"; // pictures below the fold load as they scroll into view
  img.decoding = "async";
  img.addEventListener("error", () => img.replaceWith(placeholder()), { once: true });
  wrap.append(img);
  return wrap;
}

function renderRating(item) {
  const count = Number(item.reviews) || 0;
  if (!count || item.rating === null) return el("p", "card__rating muted", "No reviews yet");
  const label = `${Number(item.rating).toFixed(1)} out of 5 from ${count} ${count === 1 ? "review" : "reviews"}`;
  const p = el("p", "card__rating", `★ ${Number(item.rating).toFixed(1)} (${count} ${count === 1 ? "review" : "reviews"})`);
  p.setAttribute("aria-label", label);
  return p;
}

async function addToCart(item, button) {
  button.disabled = true;
  try {
    const result = await addToCartRequest(item.id, 1); // null when sent to log in
    if (!result) return;
    toast(`${item.name} added to your cart.`, { type: "success" });
    button.textContent = "Added";
    setTimeout(() => (button.textContent = "Add to cart"), 1000);
  } catch (err) {
    toast(err.message, { type: "error" });
  } finally {
    button.disabled = false;
  }
}

function renderCard(item) {
  const li = el("li", "card" + (item.available ? "" : " card--sold-out"));
  li.append(renderImage(item));

  if (!item.available) li.firstChild.append(el("span", "card__tag", "Sold out"));

  const body = el("div", "card__body");
  const title = el("h2", "card__title");
  const link = el("a", "", item.name);
  link.href = itemUrl(item);
  title.append(link);
  body.append(title);
  if (item.description) body.append(el("p", "card__description", item.description));
  body.append(renderRating(item));

  const footer = el("div", "card__footer");
  footer.append(el("span", "card__price", formatMoney(item.price)));

  const button = el("button", "btn", item.available ? "Add to cart" : "Sold out");
  button.type = "button";
  button.disabled = !item.available;
  if (item.available) button.addEventListener("click", () => addToCart(item, button));
  footer.append(button);

  body.append(footer);
  li.append(body);
  return li;
}

function updateControls() {
  moreBtn.hidden = !state.hasMore;
  moreBtn.disabled = state.loading;
  moreBtn.textContent = state.loading ? "Loading…" : "Load more";

  const noItems = grid.children.length === 0;
  setStatus(statusEl, state.loading && noItems ? "Loading the menu…" : "");

  const showEmpty = noItems && !state.loading && errorBox.hidden;
  emptyEl.hidden = !showEmpty;
  if (showEmpty) {
    const filtered = Boolean(state.search || state.category || state.availableOnly);
    emptyTitle.textContent = filtered ? "No items found" : "The menu is empty";
    emptyText.textContent = filtered ? "Try a different search or clear the filters." : "Please check back soon.";
  }
}

// ---- Loading --------------------------------------------------------------

async function load({ reset }) {
  if (reset) {
    controller?.abort();
    state.offset = 0;
    state.hasMore = false;
    grid.replaceChildren();
  } else if (state.loading) {
    return;
  }

  const myId = ++requestId;
  controller = new AbortController();
  state.loading = true;
  errorBox.hidden = true;
  updateControls();

  try {
    // Public page: a 401 must not bounce a guest to the login page.
    const data = await request("GET", "/menu", undefined, {
      query: buildQuery(),
      signal: controller.signal,
      redirectOn401: false,
    });
    if (myId !== requestId) return;

    const { items, total } = unpack(data);
    grid.append(...items.map(renderCard));
    state.offset += items.length;
    state.hasMore = total !== null ? state.offset < total : items.length === PAGE_SIZE;
  } catch (err) {
    if (err.name === "AbortError" || myId !== requestId) return;
    errorText.textContent = err.message + " ";
    errorBox.hidden = false;
  } finally {
    if (myId === requestId) {
      state.loading = false;
      updateControls();
    }
  }
}

// ---- Events ---------------------------------------------------------------

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    if (tab.dataset.category === state.category) return;
    state.category = tab.dataset.category;
    for (const other of tabs) other.setAttribute("aria-pressed", String(other === tab));
    load({ reset: true });
  });
}

searchInput.addEventListener(
  "input",
  debounce(() => {
    const value = searchInput.value.trim();
    if (value === state.search) return;
    state.search = value;
    load({ reset: true });
  }, SEARCH_DELAY_MS)
);

availableToggle.addEventListener("change", () => {
  state.availableOnly = availableToggle.checked;
  load({ reset: true });
});

moreBtn.addEventListener("click", () => load({ reset: false }));
document.getElementById("retry-btn").addEventListener("click", () => load({ reset: false }));

load({ reset: true });
