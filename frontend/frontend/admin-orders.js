import { request } from "./api.js";
import { formatDate, formatMoney } from "./format.js";
import { statusBadge, toStatus } from "./status.js";
import { setStatus } from "./ui.js";

const PAGE_SIZE = 20;
const CUSTOMER_DELAY_MS = 300;

// Names of the query parameters of GET /admin/orders.
const P = { status: "status", customer: "customer_id", from: "date_from", to: "date_to", sort: "sort" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The one place that maps the API order shape to what the table uses.
function normalizeOrder(d) {
  return {
    id: d.id ?? d.order_id,
    number: d.order_number ?? d.number ?? d.id,
    customer: d.customer_name ?? d.customer?.name ?? d.user_name ?? "",
    customerId: d.customer_id ?? d.user_id ?? d.customer?.id ?? null,
    status: toStatus(d.status),
    total: Number(d.total) || 0,
    createdAt: d.created_at ?? null,
    itemCount: d.item_count ?? (Array.isArray(d.items) ? d.items.length : null),
  };
}

/**
 * The Orders tab of the admin area.
 * @param {{ onNoAccess: () => void }} opts  called when the API answers 403
 * @returns {{ load: () => void }}  load() fetches the list the first time it is called
 */
export function initOrders({ onNoAccess }) {
  const $ = (id) => document.getElementById(id);
  const rows = $("order-rows");
  const statusEl = $("order-status");
  const errorEl = $("order-filter-error");
  const moreBtn = $("order-load-more");
  const f = { status: $("of-status"), customer: $("of-customer"), from: $("of-from"), to: $("of-to"), sort: $("of-sort") };

  const state = { loaded: false, list: { offset: 0, loading: false, hasMore: false, total: null, run: 0 } };

  // ---- table -------------------------------------------------------------------------

  function renderRow(o) {
    const tr = el("tr");
    const th = el("th");
    th.scope = "row";
    th.append(`#${o.number}`);

    const customer = el("td");
    customer.append(o.customer || "—");
    if (o.customerId !== null) customer.append(" ", el("span", "muted", `(id ${o.customerId})`));

    const status = el("td");
    status.append(statusBadge(o.status));

    tr.append(
      th,
      customer,
      el("td", "", o.createdAt ? formatDate(o.createdAt, { time: true }) : "—"),
      el("td", "num", o.itemCount === null ? "—" : String(o.itemCount)),
      status,
      el("td", "num", formatMoney(o.total))
    );
    return tr;
  }

  function filtersActive() {
    return Boolean(f.status.value || f.customer.value.trim() || f.from.value || f.to.value);
  }

  function updateChrome() {
    const l = state.list;
    const count = rows.children.length;
    $("order-table-wrap").hidden = count === 0;
    moreBtn.hidden = !l.hasMore;
    moreBtn.disabled = l.loading;
    moreBtn.textContent = l.loading ? "Loading…" : "Load more";

    if (l.loading && count === 0) setStatus(statusEl, "Loading orders…");
    else if (count === 0) setStatus(statusEl, filtersActive() ? "No orders match these filters." : "There are no orders yet.");
    else if (l.total !== null) setStatus(statusEl, `Showing ${count} of ${l.total} orders.`);
    else setStatus(statusEl, `${count} ${count === 1 ? "order" : "orders"} shown.`);
  }

  // ---- loading -------------------------------------------------------------------------

  function buildQuery() {
    const customer = f.customer.value.trim();
    const hasDates = Boolean(f.from.value || f.to.value);
    return {
      [P.status]: f.status.value || undefined,
      [P.customer]: customer || undefined,
      [P.from]: f.from.value || undefined,
      [P.to]: f.to.value || undefined,
      [P.sort]: f.sort.value,
      // Days are the viewer's local days, so the server needs the offset from UTC.
      utc_offset_minutes: hasDates ? -new Date().getTimezoneOffset() : undefined,
      limit: PAGE_SIZE,
      offset: state.list.offset,
    };
  }

  async function loadList({ reset = false } = {}) {
    const l = state.list;
    if (reset) {
      l.offset = 0;
      l.hasMore = false;
      l.total = null;
      rows.replaceChildren();
    } else if (l.loading) {
      return;
    }

    const run = ++l.run;
    l.loading = true;
    updateChrome();

    try {
      const data = await request("GET", "/admin/orders", undefined, { query: buildQuery() });
      if (run !== l.run) return;

      const raw = Array.isArray(data) ? data : data?.items ?? [];
      const total = Array.isArray(data) ? null : data?.total ?? null;
      const orders = raw.map(normalizeOrder);
      rows.append(...orders.map(renderRow));
      l.offset += orders.length;
      l.total = total;
      l.hasMore = total !== null ? l.offset < total : orders.length === PAGE_SIZE;
    } catch (err) {
      if (run !== l.run) return;
      if (err.status === 403) return onNoAccess();
      setStatus(statusEl, err.message);
      l.loading = false;
      moreBtn.disabled = false;
      return;
    }
    l.loading = false;
    updateChrome();
  }

  moreBtn.addEventListener("click", () => loadList());

  // ---- filters -----------------------------------------------------------------------------

  function validate() {
    const customer = f.customer.value.trim();
    if (customer && !/^\d+$/.test(customer)) return { message: "The customer id must be a number.", field: f.customer };
    if (f.from.value && f.to.value && f.from.value > f.to.value) {
      return { message: "The start date must be on or before the end date.", field: f.from };
    }
    return null;
  }

  function applyFilters() {
    for (const input of Object.values(f)) input.removeAttribute("aria-invalid");
    const problem = validate();
    if (problem) {
      problem.field.setAttribute("aria-invalid", "true");
      errorEl.textContent = problem.message;
      errorEl.hidden = false;
      return;
    }
    errorEl.hidden = true;
    loadList({ reset: true });
  }

  let customerTimer = null;
  f.customer.addEventListener("input", () => {
    clearTimeout(customerTimer);
    customerTimer = setTimeout(applyFilters, CUSTOMER_DELAY_MS);
  });
  for (const key of ["status", "from", "to", "sort"]) f[key].addEventListener("change", applyFilters);

  $("order-filters").addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(customerTimer);
    applyFilters();
  });

  $("order-clear").addEventListener("click", () => {
    f.status.value = "";
    f.customer.value = "";
    f.from.value = "";
    f.to.value = "";
    f.sort.value = "newest";
    applyFilters();
  });

  return {
    load() {
      if (state.loaded) return;
      state.loaded = true;
      loadList({ reset: true });
    },
  };
}
