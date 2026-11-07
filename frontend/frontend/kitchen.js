import { request } from "./api.js";
import { requireRole } from "./guard.js";
import { formatTime, timeAgo } from "./format.js";
import { mountNav } from "./nav.js";
import { statusLabel, toStatus } from "./status.js";
import { setStatus } from "./ui.js";
import { toast } from "./toast.js";

mountNav();

const POLL_MS = 15_000;
const TABS = ["pending", "preparing", "ready", "completed"];
const NEXT = { pending: "preparing", preparing: "ready", ready: "completed" };
const ACTION_LABEL = { preparing: "Start preparing", ready: "Mark ready", completed: "Mark completed" };

const $ = (id) => document.getElementById(id);
const list = $("kitchen-list");
const statusEl = $("kitchen-status");
const emptyEl = $("kitchen-empty");
const noteEl = $("kitchen-note");
const alertBox = $("kitchen-alert");
const liveEl = $("kitchen-live");
const tabButtons = [...document.querySelectorAll("#kitchen-tabs [role=tab]")];

const state = {
  tab: "pending",
  run: 0, // ignores responses from superseded requests
  inFlight: false,
  timer: null,
  controller: null,
  stopped: false,
  busy: new Set(), // ids of orders whose status change is being sent
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ---- data -----------------------------------------------------------------------

// Accepts a plain array or { items }.
function unpack(data) {
  return Array.isArray(data) ? data : data?.items ?? [];
}

// The one place that maps the API order shape to what the cards use.
function normalize(o) {
  return {
    id: o.id ?? o.order_id,
    number: o.order_number ?? o.number ?? o.id,
    status: toStatus(o.status ?? state.tab),
    customer: o.customer_name ?? o.customer?.name ?? o.user_name ?? "Customer",
    createdAt: o.created_at ?? null,
    items: (o.items ?? o.lines ?? []).map((l) => ({
      name: l.name ?? l.item_name,
      quantity: Number(l.quantity) || 1,
      notes: String(l.notes ?? "").trim(),
    })),
  };
}

// Two renders of the same order produce the same signature, so unchanged cards are left alone.
const signature = (o) => JSON.stringify([o.id, o.status, o.customer, o.createdAt, o.items]);

// ---- cards ----------------------------------------------------------------------------

function renderCard(order) {
  const li = el("li", "kcard");
  li.dataset.id = order.id;
  li.dataset.sig = signature(order);

  const head = el("div", "kcard__head");
  head.append(el("h2", "kcard__title", `Order #${order.number}`));

  const when = el("div", "kcard__time");
  const time = el("time", "", formatTime(order.createdAt));
  const age = el("span", "kcard__age muted");
  age.dataset.created = order.createdAt ?? "";
  age.textContent = timeAgo(order.createdAt);
  when.append(time, age);
  head.append(when);

  li.append(head, el("p", "kcard__customer", order.customer));

  const items = el("ul", "kitems");
  for (const item of order.items) {
    const row = el("li", "kitem");
    row.append(el("span", "kitem__line", `${item.quantity} × ${item.name}`));
    if (item.notes) {
      const note = el("mark", "kitem__notes");
      note.append(el("strong", "", "Note: "), document.createTextNode(item.notes));
      row.append(note);
    }
    items.append(row);
  }
  li.append(items);

  const next = NEXT[order.status];
  if (next) {
    const button = el("button", "btn kcard__action", ACTION_LABEL[next]);
    button.type = "button";
    button.dataset.action = "advance";
    button.dataset.label = ACTION_LABEL[next];
    button.setAttribute("aria-label", `${ACTION_LABEL[next]}: order #${order.number}`);
    if (state.busy.has(order.id)) {
      button.disabled = true;
      button.textContent = "Updating…";
    }
    button.addEventListener("click", () => advance(order, next));
    li.append(button);
  }
  return li;
}

// Updates the list in place: unchanged cards are kept, changed ones swapped,
// gone ones removed and the rest reordered, so the page doesn't jump while you scroll.
function reconcile(orders) {
  const scrollY = window.scrollY;
  const active = document.activeElement;
  const activeCard = active && list.contains(active) ? active.closest(".kcard") : null;
  const activeId = activeCard?.dataset.id;

  const existing = new Map([...list.children].map((li) => [li.dataset.id, li]));

  const nodes = orders.map((order) => {
    const key = String(order.id);
    const old = existing.get(key);
    existing.delete(key);
    if (old && old.dataset.sig === signature(order)) return old;
    const fresh = renderCard(order);
    if (old) old.replaceWith(fresh);
    return fresh;
  });

  for (const gone of existing.values()) gone.remove();

  let cursor = list.firstElementChild;
  for (const node of nodes) {
    if (node === cursor) cursor = cursor.nextElementSibling;
    else list.insertBefore(node, cursor);
  }

  // A card that held focus was replaced: put focus on its new button.
  if (activeId && activeCard && !activeCard.isConnected) {
    list.querySelector(`[data-id="${CSS.escape(activeId)}"] [data-action]`)?.focus();
  }

  for (const age of list.querySelectorAll(".kcard__age")) age.textContent = timeAgo(age.dataset.created);

  emptyEl.hidden = nodes.length > 0;
  emptyEl.textContent = `No ${statusLabel(state.tab).toLowerCase()} orders right now.`;

  if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
}

function setCardBusy(id, busy) {
  const button = list.querySelector(`[data-id="${CSS.escape(String(id))}"] [data-action]`);
  if (!button) return;
  button.disabled = busy;
  button.textContent = busy ? "Updating…" : button.dataset.label;
}

// ---- status changes -------------------------------------------------------------------

function showAlert(text) {
  $("kitchen-alert-text").textContent = text;
  alertBox.hidden = false;
}

async function advance(order, next) {
  if (state.busy.has(order.id)) return;
  state.busy.add(order.id);
  setCardBusy(order.id, true);
  alertBox.hidden = true;

  try {
    await request("PATCH", `/staff/orders/${encodeURIComponent(order.id)}/status`, { status: next });
    toast(`Order #${order.number} is now ${statusLabel(next).toLowerCase()}.`, { type: "success" });
  } catch (err) {
    // 409: the customer cancelled the order in the meantime.
    const text = err.status === 409 ? err.message || "This order was cancelled." : err.message;
    showAlert(`Order #${order.number}: ${text}`);
  } finally {
    state.busy.delete(order.id);
    setCardBusy(order.id, false);
  }
  refreshNow(); // the card moves to the next tab, or disappears if it was cancelled
}

$("alert-dismiss").addEventListener("click", () => (alertBox.hidden = true));

// ---- loading and refreshing -----------------------------------------------------------

function schedule() {
  clearTimeout(state.timer);
  state.timer = state.stopped ? null : setTimeout(poll, POLL_MS);
}

function poll() {
  state.timer = null;
  if (state.stopped || document.hidden) return; // resumes from visibilitychange
  load();
}

function refreshNow() {
  state.controller?.abort();
  state.inFlight = false;
  clearTimeout(state.timer);
  return load();
}

async function load({ reset = false } = {}) {
  if (reset) {
    state.controller?.abort();
    state.inFlight = false;
    clearTimeout(state.timer);
    list.replaceChildren();
    emptyEl.hidden = true;
    setStatus(statusEl, "Loading orders…");
  } else if (state.inFlight) {
    return;
  }

  const run = ++state.run;
  state.inFlight = true;
  state.controller = new AbortController();

  try {
    const data = await request("GET", "/staff/orders", undefined, {
      query: {
        status: state.tab,
        sort: state.tab === "completed" ? undefined : "oldest", // the queue: longest-waiting first
      },
      signal: state.controller.signal,
    });
    if (run !== state.run) return;

    reconcile(unpack(data).map(normalize));
    setStatus(statusEl, "");
    noteEl.textContent = `Updated ${new Date().toLocaleTimeString()}. Refreshes every 15 seconds.`;
  } catch (err) {
    if (err.name === "AbortError" || run !== state.run) return;
    if (err.status === 403) {
      showNoAccess();
      return;
    }
    if (list.children.length === 0) setStatus(statusEl, err.message);
    else noteEl.textContent = "Couldn't refresh the orders. Trying again shortly.";
  } finally {
    if (run === state.run) state.inFlight = false;
  }
  if (run === state.run) schedule();
}

function stop() {
  state.stopped = true;
  clearTimeout(state.timer);
  state.timer = null;
  state.controller?.abort();
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !state.stopped && state.timer === null && !state.inFlight) load();
});
window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});

// ---- tabs -----------------------------------------------------------------------------

function selectTab(name, { focus = false } = {}) {
  state.tab = name;
  for (const button of tabButtons) {
    const selected = button.dataset.tab === name;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected) {
      $("kitchen-panel").setAttribute("aria-labelledby", button.id);
      if (focus) button.focus();
    }
  }
  window.history.replaceState(null, "", `#${name}`);
  load({ reset: true });
}

for (const button of tabButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.tab !== state.tab) selectTab(button.dataset.tab);
  });
}

$("kitchen-tabs").addEventListener("keydown", (event) => {
  const index = TABS.indexOf(state.tab);
  let target = null;
  if (event.key === "ArrowRight") target = TABS[(index + 1) % TABS.length];
  else if (event.key === "ArrowLeft") target = TABS[(index - 1 + TABS.length) % TABS.length];
  else if (event.key === "Home") target = TABS[0];
  else if (event.key === "End") target = TABS[TABS.length - 1];
  if (!target) return;
  event.preventDefault();
  selectTab(target, { focus: true });
});

// ---- start ----------------------------------------------------------------------------

function showNoAccess() {
  stop();
  $("kitchen").hidden = true;
  noteEl.textContent = "";
  $("no-access").hidden = false;
}

// Guests go to login; customers go back to the menu (see guard.js).
if (requireRole(["staff", "admin"])) {
  $("kitchen").hidden = false;
  const fromHash = window.location.hash.slice(1);
  selectTab(TABS.includes(fromHash) ? fromHash : "pending");
}
