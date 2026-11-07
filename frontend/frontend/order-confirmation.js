import { request } from "./api.js";
import { requireAuth } from "./auth.js";
import { formatDate, formatMoney } from "./format.js";
import { mountNav } from "./nav.js";
import { normalizeOrder } from "./order-model.js";
import { setStatus } from "./ui.js";

mountNav();

const LAST_ORDER_KEY = "last_order";

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function readStoredOrder() {
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function render(order) {
  $("order-number").textContent = `#${order.number}`;
  $("order-date").textContent = order.createdAt ? formatDate(order.createdAt, { time: true }) : "";

  const list = $("order-lines");
  list.replaceChildren(
    ...order.lines.map((line) => {
      const li = el("li", "order-line");
      const main = el("div", "order-line__main");
      main.append(el("span", "order-line__name", `${line.quantity} × ${line.name}`));
      main.append(el("span", "muted", `${formatMoney(line.unitPrice)} each`));
      if (line.notes) main.append(el("span", "order-line__notes", `Notes: ${line.notes}`));
      li.append(main, el("strong", "", formatMoney(line.lineTotal)));
      return li;
    })
  );

  $("subtotal").textContent = formatMoney(order.subtotal);
  $("discount-row").hidden = !(order.discount > 0);
  $("discount-label").textContent = order.couponCode ? `Discount (${order.couponCode})` : "Discount";
  $("discount").textContent = `−${formatMoney(order.discount)}`;
  $("total").textContent = formatMoney(order.total);

  if (order.id !== undefined && order.id !== null) {
    $("track-link").href = `order.html?id=${encodeURIComponent(order.id)}`;
  }

  setStatus($("order-status"), "");
  $("order").hidden = false;
  $("order-heading").focus();
}

async function init() {
  const id = new URLSearchParams(window.location.search).get("id");

  // Right after ordering, the POST /orders response is already here.
  const stored = readStoredOrder();
  const storedId = stored ? String(stored.id ?? stored.order_id ?? "") : "";
  if (stored && (!id || storedId === id)) {
    render(normalizeOrder(stored));
    return;
  }

  if (!id) {
    setStatus($("order-status"), "No order selected. Go back to the menu to place one.");
    return;
  }

  try {
    render(normalizeOrder(await request("GET", `/orders/${encodeURIComponent(id)}`)));
  } catch (err) {
    setStatus($("order-status"), err.status === 404 ? "We couldn't find this order." : err.message);
  }
}

if (requireAuth()) init();
