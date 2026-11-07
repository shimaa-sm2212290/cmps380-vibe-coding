import { request } from "./api.js";
import { formatDate } from "./format.js";
import { setStatus } from "./ui.js";
import { toast } from "./toast.js";

const CODE_RE = /^[A-Za-z0-9_-]{3,50}$/;

// Names of the fields when writing to /coupons.
const FIELDS = { percentage: "percentage", active: "is_active", expires: "expires_at", maxUses: "max_uses" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The one place that maps the API coupon shape to what the page uses.
function normalizeCoupon(d) {
  return {
    id: d.id,
    code: d.code ?? "",
    percentage: Number(d.percentage ?? d.percent ?? d.discount_percent) || 0,
    active: d.is_active ?? d.active ?? true,
    expires: d.expires_at ?? d.expiry_date ?? d.expires ?? null,
    uses: Number(d.used_count ?? d.uses ?? d.times_used) || 0,
    maxUses: d.max_uses ?? d.usage_limit ?? null,
  };
}

// "2026-12-31T00:00:00Z" or "2026-12-31" -> "2026-12-31" (the date the server holds), else "".
function dateOnly(value) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value ?? ""));
  return m ? m[1] : "";
}

const todayString = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local

/**
 * The Coupons tab of the admin area.
 * @param {{ onNoAccess: () => void }} opts  called when the API answers 403
 * @returns {{ load: () => void }}  load() fetches the list the first time it is called
 */
export function initCoupons({ onNoAccess }) {
  const $ = (id) => document.getElementById(id);
  const rows = $("coupon-rows");
  const statusEl = $("coupon-status");
  const noteEl = $("coupon-note");
  const alertBox = $("coupon-alert");
  const dialog = $("coupon-dialog");
  const form = $("coupon-form");

  const f = { code: $("cf-code"), percentage: $("cf-percentage"), expires: $("cf-expires"), maxUses: $("cf-max-uses") };
  const errs = {
    code: $("cf-code-error"),
    percentage: $("cf-percentage-error"),
    expires: $("cf-expires-error"),
    maxUses: $("cf-max-uses-error"),
    form: $("cf-form-error"),
  };

  const state = { items: new Map(), loaded: false, run: 0, editing: null, busy: false, conflict: null };

  // ---- messages -----------------------------------------------------------------

  function showNote(text) {

    if (text) toast(text, { type: "success" }); // "" just means "clear", which a toast does by itself

  }

  function showAlert(text, { coupon = null, canTurnOff = false } = {}) {
    $("coupon-alert-text").textContent = text;
    $("coupon-turn-off").hidden = !canTurnOff;
    state.conflict = canTurnOff ? coupon : null;
    alertBox.hidden = false;
  }

  function hideAlert() {
    alertBox.hidden = true;
    state.conflict = null;
  }

  $("coupon-alert-dismiss").addEventListener("click", hideAlert);

  // ---- the table ------------------------------------------------------------------

  function renderRow(c) {
    const tr = el("tr");
    tr.dataset.id = c.id;

    const th = el("th");
    th.scope = "row";
    th.append(el("code", "coupon-code", c.code));

    // active on/off switch, with its state in words as well
    const activeCell = el("td");
    const wrap = el("div", "switch-cell");
    const toggle = el("button", "switch");
    toggle.type = "button";
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-checked", String(c.active));
    toggle.setAttribute("aria-label", `Coupon ${c.code} active`);
    toggle.addEventListener("click", () => toggleActive(state.items.get(String(c.id)) ?? c, toggle));
    wrap.append(toggle, el("span", "", c.active ? "Active" : "Inactive"));
    activeCell.append(wrap);

    // expiry
    const expiryCell = el("td");
    const day = dateOnly(c.expires);
    if (day) {
      expiryCell.append(formatDate(day));
      if (day < todayString()) expiryCell.append(" ", el("span", "status status--cancelled", "Expired"));
    } else {
      expiryCell.append(el("span", "muted", "No expiry"));
    }

    // uses / maximum uses
    const usesCell = el("td");
    usesCell.append(`${c.uses} / ${c.maxUses ?? "no limit"}`);
    if (c.maxUses !== null && c.uses >= c.maxUses) usesCell.append(" ", el("span", "status status--completed", "Used up"));

    const actions = el("td");
    const group = el("div", "admin-actions");
    const edit = el("button", "btn btn--quiet btn--small", "Edit");
    edit.type = "button";
    edit.setAttribute("aria-label", `Edit coupon ${c.code}`);
    edit.addEventListener("click", () => openDialog(state.items.get(String(c.id)) ?? c));
    const del = el("button", "btn btn--quiet btn--small", "Delete");
    del.type = "button";
    del.setAttribute("aria-label", `Delete coupon ${c.code}`);
    del.addEventListener("click", () => removeCoupon(state.items.get(String(c.id)) ?? c, del));
    group.append(edit, del);
    actions.append(group);

    tr.append(th, el("td", "", `${c.percentage}%`), activeCell, expiryCell, usesCell, actions);
    return tr;
  }

  const rowFor = (id) => rows.querySelector(`[data-id="${CSS.escape(String(id))}"]`);

  function replaceRow(c) {
    state.items.set(String(c.id), c);
    rowFor(c.id)?.replaceWith(renderRow(c));
  }

  function updateChrome() {
    const count = rows.children.length;
    $("coupon-table-wrap").hidden = count === 0;
    if (count === 0) setStatus(statusEl, state.run && !state.loading ? "There are no coupons yet. Use New coupon to create one." : "Loading coupons…");
    else setStatus(statusEl, `${count} ${count === 1 ? "coupon" : "coupons"}.`);
  }

  async function loadList() {
    const run = ++state.run;
    state.loading = true;
    rows.replaceChildren();
    state.items.clear();
    setStatus(statusEl, "Loading coupons…");

    try {
      const data = await request("GET", "/coupons");
      if (run !== state.run) return;
      const items = (Array.isArray(data) ? data : data?.items ?? []).map(normalizeCoupon);
      for (const c of items) state.items.set(String(c.id), c);
      rows.append(...items.map(renderRow));
    } catch (err) {
      if (run !== state.run) return;
      if (err.status === 403) return onNoAccess();
      state.loading = false;
      setStatus(statusEl, err.message);
      return;
    }
    state.loading = false;
    updateChrome();
  }

  // ---- on/off switch ---------------------------------------------------------------

  async function toggleActive(c, button) {
    const next = !c.active;
    button.disabled = true;
    hideAlert();
    showNote("");
    try {
      const resp = await request("PATCH", `/coupons/${encodeURIComponent(c.id)}`, { [FIELDS.active]: next });
      replaceRow(resp?.id !== undefined ? normalizeCoupon(resp) : { ...c, active: next });
      rowFor(c.id)?.querySelector('[role="switch"]')?.focus();
    } catch (err) {
      button.disabled = false;
      showAlert(`Couldn't turn coupon ${c.code} ${next ? "on" : "off"}: ${err.message}`);
    }
  }

  // ---- delete ------------------------------------------------------------------------

  async function removeCoupon(c, button) {
    if (!window.confirm(`Delete coupon "${c.code}"? This can't be undone.`)) return;
    showNote("");
    hideAlert();
    button.disabled = true;
    try {
      await request("DELETE", `/coupons/${encodeURIComponent(c.id)}`);
      rowFor(c.id)?.remove();
      state.items.delete(String(c.id));
      updateChrome();
      showNote(`Deleted coupon "${c.code}".`);
    } catch (err) {
      button.disabled = false;
      // e.g. 409: it has been used. Turning it off is the usual way out.
      showAlert(`Can't delete coupon "${c.code}": ${err.message}`, { coupon: c, canTurnOff: c.active });
    }
  }

  $("coupon-turn-off").addEventListener("click", async () => {
    const c = state.conflict;
    if (!c) return;
    const button = $("coupon-turn-off");
    button.disabled = true;
    try {
      const resp = await request("PATCH", `/coupons/${encodeURIComponent(c.id)}`, { [FIELDS.active]: false });
      replaceRow(resp?.id !== undefined ? normalizeCoupon(resp) : { ...c, active: false });
      hideAlert();
      showNote(`Coupon "${c.code}" is now off.`);
    } catch (err) {
      showAlert(`Couldn't turn coupon "${c.code}" off: ${err.message}`, { coupon: c, canTurnOff: true });
    } finally {
      button.disabled = false;
    }
  });

  // ---- the create / edit dialog ---------------------------------------------------

  function setFieldError(key, text) {
    errs[key].textContent = text;
    errs[key].hidden = !text;
    if (key !== "form") {
      if (text) f[key].setAttribute("aria-invalid", "true");
      else f[key].removeAttribute("aria-invalid");
    }
  }

  const clearErrors = () => Object.keys(errs).forEach((key) => setFieldError(key, ""));

  for (const key of ["code", "percentage", "expires", "maxUses"]) f[key].addEventListener("input", () => setFieldError(key, ""));

  function setBusy(busy) {
    state.busy = busy;
    for (const control of form.elements) control.disabled = busy;
    $("cf-save").textContent = busy ? "Saving…" : "Save";
  }

  function openDialog(c) {
    state.editing = c;
    form.reset();
    clearErrors();

    $("coupon-dialog-title").textContent = c ? `Edit coupon ${c.code}` : "New coupon";
    f.code.value = c?.code ?? "";
    f.code.readOnly = Boolean(c); // the code can't be changed once created
    $("cf-code-hint").textContent = c ? "The code can't be changed." : "3 to 50 letters, digits, - or _.";
    f.percentage.value = c ? String(c.percentage) : "";
    f.expires.value = c ? dateOnly(c.expires) : "";
    f.expires.min = c ? "" : todayString(); // new coupons can't expire in the past; old ones stay editable
    f.maxUses.value = c?.maxUses ?? "";

    dialog.showModal();
    (c ? f.percentage : f.code).focus();
  }

  // Returns the values, or null after showing what is wrong.
  function collect() {
    const creating = !state.editing;
    const code = f.code.value.trim();
    const pctText = f.percentage.value.trim();
    const maxText = f.maxUses.value.trim();
    let first = null;
    const fail = (key, message) => {
      setFieldError(key, message);
      first ??= f[key];
    };

    if (creating && !CODE_RE.test(code)) fail("code", "Use 3 to 50 letters, digits, - or _ (no spaces).");

    const percentage = /^\d{1,3}$/.test(pctText) ? Number(pctText) : NaN;
    if (!(percentage >= 1 && percentage <= 100)) fail("percentage", "Enter a whole number from 1 to 100.");

    let maxUses = null;
    if (maxText) {
      if (/^\d+$/.test(maxText) && Number(maxText) >= 1) maxUses = Number(maxText);
      else fail("maxUses", "Enter a whole number of 1 or more, or leave it empty for unlimited.");
    }

    if (first) {
      first.focus();
      return null;
    }
    return { code, percentage, expires: f.expires.value || null, maxUses };
  }

  // Only what changed; a cleared expiry or limit is sent as null.
  function diff(values, c) {
    const changes = {};
    if (values.percentage !== c.percentage) changes[FIELDS.percentage] = values.percentage;
    if (values.expires !== (dateOnly(c.expires) || null)) changes[FIELDS.expires] = values.expires;
    if (values.maxUses !== (c.maxUses ?? null)) changes[FIELDS.maxUses] = values.maxUses;
    return changes;
  }

  const SERVER_FIELD = { code: "code", percentage: "percentage", expires_at: "expires", max_uses: "maxUses" };

  function showServerError(err, creating) {
    if (err.status === 409 && creating) {
      setFieldError("code", err.message); // the code is already taken
      f.code.focus();
      return;
    }
    let handled = false;
    if (Array.isArray(err.detail)) {
      for (const d of err.detail) {
        const key = SERVER_FIELD[Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : ""];
        if (key) {
          setFieldError(key, d.msg);
          handled = true;
        }
      }
    }
    if (handled) form.querySelector('[aria-invalid="true"]')?.focus();
    else setFieldError("form", err.message);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const values = collect();
    if (!values) return;

    const creating = !state.editing;
    let changes = null;
    if (!creating) {
      changes = diff(values, state.editing);
      if (Object.keys(changes).length === 0) {
        setFieldError("form", "There is nothing to save: no changes were made.");
        return;
      }
    }

    setBusy(true);
    try {
      if (creating) {
        const body = { code: values.code, [FIELDS.percentage]: values.percentage };
        if (values.expires) body[FIELDS.expires] = values.expires;
        if (values.maxUses !== null) body[FIELDS.maxUses] = values.maxUses;
        await request("POST", "/coupons", body);
        setBusy(false);
        dialog.close();
        showNote(`Created coupon "${values.code}".`);
        await loadList();
      } else {
        const c = state.editing;
        const resp = await request("PATCH", `/coupons/${encodeURIComponent(c.id)}`, changes);
        const updated = resp?.id !== undefined
          ? normalizeCoupon(resp)
          : { ...c, percentage: values.percentage, expires: values.expires, maxUses: values.maxUses };
        replaceRow(updated);
        setBusy(false);
        dialog.close();
        showNote(`Saved coupon "${c.code}".`);
      }
    } catch (err) {
      setBusy(false);
      showServerError(err, creating);
    }
  });

  $("cf-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (state.busy) event.preventDefault(); // not in the middle of a save
  });

  $("new-coupon-btn").addEventListener("click", () => {
    showNote("");
    hideAlert();
    openDialog(null);
  });

  return {
    load() {
      if (state.loaded) return;
      state.loaded = true;
      loadList();
    },
  };
}
