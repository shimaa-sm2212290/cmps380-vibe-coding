import { request } from "./api.js";
import { requireAuth } from "./auth.js";
import { formatDate, formatMoney } from "./format.js";
import { mountNav } from "./nav.js";
import { normalizeOrderSummary } from "./order-model.js";
import { statusBadge } from "./status.js";
import { setStatus } from "./ui.js";

mountNav();

const PAGE_SIZE = 10;

const $ = (id) => document.getElementById(id);
const statusEl = $("orders-status");
const emptyEl = $("orders-empty");
const list = $("orders");
const errorBox = $("orders-error");
const moreBtn = $("load-more");

const state = { offset: 0, loading: false, hasMore: false };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Accepts a plain array or { items, total }.
function unpack(data) {
  const raw = Array.isArray(data) ? data : data?.items ?? [];
  return { orders: raw.map(normalizeOrderSummary), total: Array.isArray(data) ? null : data?.total ?? null };
}

function renderOrder(order) {
  const li = el("li", "order-card");

  const head = el("div", "order-card__head");
  const link = el("a", "order-card__number", `Order #${order.number}`);
  link.href = `order.html?id=${encodeURIComponent(order.id)}`;
  head.append(link, statusBadge(order.status));

  const meta = el("p", "order-card__meta muted");
  const parts = [];
  if (order.createdAt) parts.push(formatDate(order.createdAt, { time: true }));
  if (order.itemCount !== null && order.itemCount !== undefined) {
    parts.push(`${order.itemCount} ${order.itemCount === 1 ? "item" : "items"}`);
  }
  meta.textContent = parts.join(", ");

  li.append(head, meta, el("strong", "order-card__total", formatMoney(order.total)));
  return li;
}

function updateControls() {
  moreBtn.hidden = !state.hasMore;
  moreBtn.disabled = state.loading;
  moreBtn.textContent = state.loading ? "Loading…" : "Load more";

  const noOrders = list.children.length === 0;
  setStatus(statusEl, state.loading && noOrders ? "Loading your orders…" : "");
  emptyEl.hidden = !(noOrders && !state.loading && errorBox.hidden);
}

async function load() {
  if (state.loading) return;
  state.loading = true;
  errorBox.hidden = true;
  updateControls();

  try {
    // Newest first is the server's order; paging follows it.
    const data = await request("GET", "/orders", undefined, {
      query: { limit: PAGE_SIZE, offset: state.offset },
    });
    const { orders, total } = unpack(data);
    list.append(...orders.map(renderOrder));
    state.offset += orders.length;
    state.hasMore = total !== null ? state.offset < total : orders.length === PAGE_SIZE;
  } catch (err) {
    $("orders-error-text").textContent = err.message + " ";
    errorBox.hidden = false;
  } finally {
    state.loading = false;
    updateControls();
  }
}

moreBtn.addEventListener("click", load);
$("retry-btn").addEventListener("click", load);

if (requireAuth()) load();
