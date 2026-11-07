import { request } from "./api.js";
import { formatDate, formatMoney } from "./format.js";
import { setStatus } from "./ui.js";

const MAX_DAYS = 366;
const DEFAULT_DAYS = 30;
const SVG_NS = "http://www.w3.org/2000/svg";

// Names of the query parameters of GET /admin/stats/daily.
const P = { from: "date_from", to: "date_to" };

// ---- dates (all "YYYY-MM-DD", in the viewer's local calendar) ----------------------------------

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parseYmd(text) {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(text, n) {
  const d = parseYmd(text);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

// Number of days from..to inclusive (UTC maths, so daylight saving can't skew it).
function dayCount(from, to) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1;
}

function eachDay(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

// ---- chart (plain SVG) ----------------------------------------------------------------------

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

// A round step so the axis reads 0, 50, 100, ... instead of 0, 37, 74.
function niceScale(max, ticks, integer) {
  if (max <= 0) return { step: 1, top: ticks };
  let raw = max / ticks;
  if (integer) raw = Math.max(1, raw);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / magnitude;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * magnitude;
  return { step, top: Math.ceil(max / step) * step };
}

const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function barChart({ days, values, integer, formatTick, formatValue, label }) {
  const W = 720;
  const H = 240;
  const m = { top: 12, right: 8, bottom: 30, left: 56 };
  const plotW = W - m.left - m.right;
  const plotH = H - m.top - m.bottom;

  const { step, top } = niceScale(Math.max(0, ...values), 4, integer);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart__svg", role: "img", "aria-label": label });

  // gridlines and the value axis
  const lines = Math.round(top / step);
  for (let k = 0; k <= lines; k++) {
    const y = m.top + plotH - (k / lines) * plotH;
    svg.append(svgEl("line", { x1: m.left, x2: W - m.right, y1: y, y2: y, class: "chart__grid" }));
    svg.append(svgEl("text", { x: m.left - 8, y: y + 4, "text-anchor": "end", class: "chart__tick" }, formatTick(k * step)));
  }

  // bars; each one has a tooltip with the exact value
  const slot = plotW / days.length;
  const barWidth = Math.min(48, Math.max(1, slot * 0.72));
  days.forEach((day, i) => {
    const height = (values[i] / top) * plotH;
    const bar = svgEl("rect", {
      x: m.left + i * slot + (slot - barWidth) / 2,
      y: m.top + plotH - height,
      width: barWidth,
      height: values[i] > 0 ? Math.max(1, height) : 0,
      class: "chart__bar",
    });
    bar.append(svgEl("title", {}, `${formatDate(day)}: ${formatValue(values[i])}`));
    svg.append(bar);
  });

  // date labels, thinned out so they never overlap
  const stride = Math.ceil(days.length / 8);
  days.forEach((day, i) => {
    if (i % stride !== 0) return;
    svg.append(
      svgEl("text", { x: m.left + i * slot + slot / 2, y: H - 10, "text-anchor": "middle", class: "chart__tick" }, shortDate.format(parseYmd(day)))
    );
  });

  return svg;
}

// ---- the tab ------------------------------------------------------------------------------------

// The one place that maps the API day shape to what the page uses.
function normalizeDay(d) {
  return {
    day: String(d.date ?? d.day ?? "").slice(0, 10),
    revenue: Number(d.revenue ?? d.total_revenue ?? d.total) || 0,
    orders: Number(d.orders ?? d.order_count ?? d.orders_count) || 0,
  };
}

/**
 * The Statistics tab of the admin area.
 * @param {{ onNoAccess: () => void }} opts  called when the API answers 403
 * @returns {{ load: () => void }}  load() fetches the default range the first time it is called
 */
export function initStats({ onNoAccess }) {
  const $ = (id) => document.getElementById(id);
  const form = $("stats-form");
  const fromInput = $("sf-from");
  const toInput = $("sf-to");
  const errorEl = $("stats-error");
  const statusEl = $("stats-status");
  const body = $("stats-body");

  const state = { loaded: false, run: 0, controller: null };

  const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat();

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function setRange(days) {
    const today = ymd(new Date());
    toInput.value = today;
    fromInput.value = addDays(today, -(days - 1));
  }

  // Returns a message, or null when the range is fine.
  function validate() {
    const from = fromInput.value;
    const to = toInput.value;
    if (!from || !to) return "Choose both a start and an end date.";
    if (from > to) return "The start date must be on or before the end date.";
    if (dayCount(from, to) > MAX_DAYS) return `Choose a range of at most ${MAX_DAYS} days.`;
    return null;
  }

  function render(days, serverTotals) {
    const revenue = days.map((d) => d.revenue);
    const orders = days.map((d) => d.orders);
    const sumRevenue = serverTotals?.revenue ?? revenue.reduce((a, b) => a + b, 0);
    const sumOrders = serverTotals?.orders ?? orders.reduce((a, b) => a + b, 0);

    $("st-revenue").textContent = formatMoney(sumRevenue);
    $("st-orders").textContent = whole.format(sumOrders);
    $("st-average").textContent = sumOrders ? formatMoney(sumRevenue / sumOrders) : "—";

    const labels = days.map((d) => d.day);
    $("chart-revenue").replaceChildren(
      barChart({
        days: labels,
        values: revenue,
        integer: false,
        formatTick: (v) => compact.format(v),
        formatValue: (v) => formatMoney(v),
        label: `Revenue per day from ${formatDate(labels[0])} to ${formatDate(labels[labels.length - 1])}. Total ${formatMoney(sumRevenue)}.`,
      })
    );
    $("chart-orders").replaceChildren(
      barChart({
        days: labels,
        values: orders,
        integer: true,
        formatTick: (v) => whole.format(v),
        formatValue: (v) => `${whole.format(v)} ${v === 1 ? "order" : "orders"}`,
        label: `Orders per day from ${formatDate(labels[0])} to ${formatDate(labels[labels.length - 1])}. Total ${whole.format(sumOrders)}.`,
      })
    );

    // the same numbers as a table, for screen readers and for copying
    $("stats-rows").replaceChildren(
      ...days.map((d) => {
        const tr = document.createElement("tr");
        const th = document.createElement("th");
        th.scope = "row";
        th.textContent = formatDate(d.day);
        const o = document.createElement("td");
        o.className = "num";
        o.textContent = whole.format(d.orders);
        const r = document.createElement("td");
        r.className = "num";
        r.textContent = formatMoney(d.revenue);
        tr.append(th, o, r);
        return tr;
      })
    );

    setStatus(statusEl, sumOrders === 0 ? "There were no orders in this range." : "");
    body.hidden = false;
  }

  async function loadStats() {
    errorEl.hidden = true;
    const problem = validate();
    if (problem) {
      showError(problem);
      return;
    }

    state.controller?.abort();
    state.controller = new AbortController();
    const run = ++state.run;
    const from = fromInput.value;
    const to = toInput.value;
    setStatus(statusEl, "Loading statistics…");

    try {
      const data = await request("GET", "/admin/stats/daily", undefined, {
        query: {
          [P.from]: from,
          [P.to]: to,
          // Always sent, so a "day" is the viewer's local day (midnight to midnight).
          utc_offset_minutes: -new Date().getTimezoneOffset(),
        },
        signal: state.controller.signal,
      });
      if (run !== state.run) return;

      const list = (Array.isArray(data) ? data : data?.days ?? data?.items ?? data?.data ?? []).map(normalizeDay);
      const byDay = new Map(list.map((d) => [d.day, d]));
      // Days without orders may be missing from the answer: show them as zero so the chart has no gaps.
      const days = eachDay(from, to).map((day) => byDay.get(day) ?? { day, revenue: 0, orders: 0 });

      const t = data?.totals;
      const serverTotals = t
        ? { revenue: Number(t.total_revenue ?? t.revenue), orders: Number(t.total_orders ?? t.orders) }
        : null;
      render(days, serverTotals && Number.isFinite(serverTotals.revenue) && Number.isFinite(serverTotals.orders) ? serverTotals : null);
    } catch (err) {
      if (err.name === "AbortError" || run !== state.run) return;
      if (err.status === 403) return onNoAccess();
      body.hidden = true;
      setStatus(statusEl, "");
      // includes the server's own message when it refuses a range longer than 366 days
      showError(err.message);
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadStats();
  });

  for (const button of form.querySelectorAll("[data-days]")) {
    button.addEventListener("click", () => {
      setRange(Number(button.dataset.days));
      loadStats();
    });
  }

  return {
    load() {
      if (state.loaded) return;
      state.loaded = true;
      setRange(DEFAULT_DAYS);
      loadStats();
    },
  };
}
