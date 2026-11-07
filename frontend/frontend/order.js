import { request } from "./api.js";
import { requireAuth } from "./auth.js";
import { formatDate, formatMoney } from "./format.js";
import { mountNav } from "./nav.js";
import { normalizeOrder, normalizeStatusResponse } from "./order-model.js";
import { STEPS, isFinal, statusBadge, statusLabel } from "./status.js";
import { setStatus } from "./ui.js";

mountNav();

const POLL_MS = 10_000;

const $ = (id) => document.getElementById(id);
const orderId = new URLSearchParams(window.location.search).get("id");

let currentStatus = null;
let history = [];

// polling state
let timer = null;
let controller = null;
let inFlight = false;
let stopped = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---- rendering ----------------------------------------------------------------

function renderTimeline(status) {
  const cancelled = status === "cancelled";
  $("cancelled").hidden = !cancelled;
  $("timeline").hidden = cancelled;
  if (cancelled) return;

  const index = STEPS.indexOf(status);
  const finished = status === "completed";

  $("timeline").replaceChildren(
    ...STEPS.map((step, i) => {
      const done = index !== -1 && (i < index || (finished && i === index));
      const current = i === index && !finished;
      const li = el("li", `timeline__step ${done ? "timeline__step--done" : current ? "timeline__step--current" : ""}`);
      if (current) li.setAttribute("aria-current", "step");

      const marker = el("span", "timeline__marker", done ? "✓" : "");
      marker.setAttribute("aria-hidden", "true");

      const body = el("div", "timeline__body");
      body.append(el("span", "timeline__label", statusLabel(step)));
      const at = history.find((h) => h.status === step)?.at;
      if (at) body.append(el("span", "muted timeline__time", formatDate(at, { time: true })));
      body.append(el("span", "sr-only", done ? " (done)" : current ? " (current step)" : " (not reached yet)"));

      li.append(marker, body);
      return li;
    })
  );
}

function renderStatus(status, newHistory) {
  if (newHistory?.length) history = newHistory;
  const changed = status !== currentStatus;
  currentStatus = status;

  $("status-badge").replaceChildren(statusBadge(status));
  renderTimeline(status);
  if (changed) $("status-live").textContent = `Order status: ${statusLabel(status)}`;
}

function setRefreshNote(text) {
  $("refresh-note").textContent = text;
}

function renderOrder(order) {
  document.title = `Order #${order.number}`;
  $("order-heading").textContent = `Order #${order.number}`;
  $("order-date").textContent = order.createdAt ? formatDate(order.createdAt, { time: true }) : "";

  $("order-lines").replaceChildren(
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

  renderStatus(order.status, order.history);
  setStatus($("order-message"), "");
  $("order").hidden = false;
}

// ---- polling -------------------------------------------------------------------

function stopPolling() {
  stopped = true;
  clearTimeout(timer);
  timer = null;
  controller?.abort();
}

function schedule() {
  clearTimeout(timer);
  timer = stopped ? null : setTimeout(poll, POLL_MS);
}

async function poll() {
  timer = null;
  if (stopped || inFlight) return;
  if (document.hidden) return; // resumes from the visibilitychange handler

  inFlight = true;
  controller = new AbortController();
  try {
    const data = await request("GET", `/orders/${encodeURIComponent(orderId)}/status`, undefined, {
      signal: controller.signal,
    });
    const { status, history: newHistory } = normalizeStatusResponse(data);
    renderStatus(status, newHistory);

    if (isFinal(status)) {
      stopPolling();
      setRefreshNote(status === "completed" ? "This order is complete." : "No more updates for this order.");
      return;
    }
    setRefreshNote(`Updates automatically. Last checked ${new Date().toLocaleTimeString()}.`);
  } catch (err) {
    if (err.name === "AbortError") return;
    if (err.status === 404) {
      stopPolling();
      setRefreshNote("This order can no longer be found.");
      return;
    }
    setRefreshNote("Couldn't refresh the status. Trying again shortly.");
  } finally {
    inFlight = false;
  }
  schedule();
}

// Pause while the tab is in the background; check right away when it comes back.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !stopped && timer === null && !inFlight && currentStatus !== null) poll();
});

// Page closed or navigated away: no more requests.
window.addEventListener("pagehide", stopPolling);

// Restored from the back/forward cache: start fresh.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});

// ---- start ---------------------------------------------------------------------

async function init() {
  if (!orderId) {
    setStatus($("order-message"), "No order selected. Open one from My orders.");
    return;
  }
  try {
    const order = normalizeOrder(await request("GET", `/orders/${encodeURIComponent(orderId)}`));
    renderOrder(order);
    $("order-heading").focus();

    if (isFinal(order.status)) {
      stopped = true;
      setRefreshNote(order.status === "completed" ? "This order is complete." : "No more updates for this order.");
    } else {
      setRefreshNote("Updates automatically every 10 seconds.");
      schedule();
    }
  } catch (err) {
    setStatus($("order-message"), err.status === 404 ? "We couldn't find this order." : err.message);
  }
}

if (requireAuth()) init();
