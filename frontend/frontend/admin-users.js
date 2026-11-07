import { request } from "./api.js";
import { getUser } from "./auth.js";
import { formatDate } from "./format.js";
import { setStatus } from "./ui.js";
import { toast } from "./toast.js";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;
const ROLES = ["customer", "staff", "admin"];

// Name of the active flag when writing to /admin/users.
const ACTIVE_KEY = "is_active";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

// The one place that maps the API user shape to what the page uses.
function normalizeUser(d) {
  return {
    id: d.id,
    name: d.name ?? "",
    email: d.email ?? "",
    role: String(d.role ?? "customer").toLowerCase(),
    active: d.is_active ?? d.active ?? true,
    createdAt: d.created_at ?? null,
  };
}

// Is this row the admin who is looking at the page?
function isSelf(u) {
  const me = getUser();
  if (!me) return false;
  if (me.id !== undefined && u.id !== undefined && String(me.id) === String(u.id)) return true;
  return Boolean(me.email) && me.email.toLowerCase() === u.email.toLowerCase();
}

const displayName = (u) => u.name || u.email;

/**
 * The Users tab of the admin area.
 * @param {{ onNoAccess: () => void }} opts  called when the API answers 403
 * @returns {{ load: () => void }}  load() fetches the list the first time it is called
 */
export function initUsers({ onNoAccess }) {
  const $ = (id) => document.getElementById(id);
  const rows = $("user-rows");
  const statusEl = $("user-status");
  const noteEl = $("user-note");
  const alertBox = $("user-alert");
  const moreBtn = $("user-load-more");
  const dialog = $("user-dialog");
  const form = $("user-form");

  const filters = { search: $("uf-search"), role: $("uf-role"), status: $("uf-status") };
  const f = { name: $("ud-name"), email: $("ud-email") };
  const errs = { name: $("ud-name-error"), email: $("ud-email-error"), form: $("ud-form-error") };

  const state = {
    items: new Map(),
    loaded: false,
    list: { offset: 0, loading: false, hasMore: false, total: null, run: 0 },
    search: "",
    editing: null,
    busy: false,
    conflict: null, // user whose delete returned 409
  };

  // ---- messages ---------------------------------------------------------------------

  function showNote(text) {

    if (text) toast(text, { type: "success" }); // "" just means "clear", which a toast does by itself

  }

  function showAlert(text, { user = null, canDisable = false } = {}) {
    $("user-alert-text").textContent = text;
    $("user-disable").hidden = !canDisable;
    state.conflict = canDisable ? user : null;
    alertBox.hidden = false;
  }

  function hideAlert() {
    alertBox.hidden = true;
    state.conflict = null;
  }

  $("user-alert-dismiss").addEventListener("click", hideAlert);

  // ---- the table ----------------------------------------------------------------------

  function renderRow(u) {
    const self = isSelf(u);
    const tr = el("tr");
    tr.dataset.id = u.id;

    const th = el("th");
    th.scope = "row";
    th.append(el("span", "", u.name || "(no name)"));
    if (self) th.append(" ", el("span", "you-tag", "You"));

    // role
    const roleCell = el("td");
    const select = el("select", "role-select");
    select.setAttribute("aria-label", self ? `Role of ${displayName(u)} (not available for your own account)` : `Role of ${displayName(u)}`);
    const roles = ROLES.includes(u.role) ? ROLES : [...ROLES, u.role];
    for (const role of roles) {
      const option = el("option", "", capitalize(role));
      option.value = role;
      select.append(option);
    }
    select.value = u.role;
    select.disabled = self;
    select.addEventListener("change", () => changeRole(state.items.get(String(u.id)) ?? u, select));
    roleCell.append(select);

    // enabled / disabled switch
    const activeCell = el("td");
    const wrap = el("div", "switch-cell");
    const toggle = el("button", "switch");
    toggle.type = "button";
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-checked", String(u.active));
    toggle.setAttribute("aria-label", self ? `Account of ${displayName(u)} active (not available for your own account)` : `Account of ${displayName(u)} active`);
    toggle.disabled = self;
    toggle.addEventListener("click", () => toggleActive(state.items.get(String(u.id)) ?? u, toggle));
    wrap.append(toggle, el("span", "", u.active ? "Active" : "Disabled"));
    activeCell.append(wrap);

    // actions
    const actions = el("td");
    const group = el("div", "admin-actions");
    const edit = el("button", "btn btn--quiet btn--small", "Edit");
    edit.type = "button";
    edit.disabled = self;
    edit.setAttribute("aria-label", self ? "Edit (not available for your own account, use Profile)" : `Edit ${displayName(u)}`);
    edit.addEventListener("click", () => openDialog(state.items.get(String(u.id)) ?? u));
    const del = el("button", "btn btn--quiet btn--small", "Delete");
    del.type = "button";
    del.disabled = self;
    del.setAttribute("aria-label", self ? "Delete (not available for your own account)" : `Delete ${displayName(u)}`);
    del.addEventListener("click", () => removeUser(state.items.get(String(u.id)) ?? u, del));
    group.append(edit, del);
    actions.append(group);

    tr.append(
      th,
      el("td", "admin-email", u.email),
      roleCell,
      activeCell,
      el("td", "", u.createdAt ? formatDate(u.createdAt) : "—"),
      actions
    );
    return tr;
  }

  const rowFor = (id) => rows.querySelector(`[data-id="${CSS.escape(String(id))}"]`);

  function replaceRow(u) {
    state.items.set(String(u.id), u);
    rowFor(u.id)?.replaceWith(renderRow(u));
  }

  function filtersActive() {
    return Boolean(state.search || filters.role.value || filters.status.value);
  }

  function updateChrome() {
    const l = state.list;
    const count = rows.children.length;
    $("user-table-wrap").hidden = count === 0;
    moreBtn.hidden = !l.hasMore;
    moreBtn.disabled = l.loading;
    moreBtn.textContent = l.loading ? "Loading…" : "Load more";

    if (l.loading && count === 0) setStatus(statusEl, "Loading users…");
    else if (count === 0) setStatus(statusEl, filtersActive() ? "No users match these filters." : "There are no users yet.");
    else if (l.total !== null) setStatus(statusEl, `Showing ${count} of ${l.total} users.`);
    else setStatus(statusEl, `${count} ${count === 1 ? "user" : "users"} shown.`);
  }

  async function loadList({ reset = false } = {}) {
    const l = state.list;
    if (reset) {
      l.offset = 0;
      l.hasMore = false;
      l.total = null;
      rows.replaceChildren();
      state.items.clear();
    } else if (l.loading) {
      return;
    }

    const run = ++l.run;
    l.loading = true;
    updateChrome();

    try {
      const data = await request("GET", "/admin/users", undefined, {
        query: {
          role: filters.role.value || undefined,
          is_active: filters.status.value === "active" ? "true" : filters.status.value === "disabled" ? "false" : undefined,
          search: state.search || undefined,
          limit: PAGE_SIZE,
          offset: l.offset,
        },
      });
      if (run !== l.run) return;

      const raw = Array.isArray(data) ? data : data?.items ?? [];
      const total = Array.isArray(data) ? null : data?.total ?? null;
      const users = raw.map(normalizeUser);
      for (const u of users) state.items.set(String(u.id), u);
      rows.append(...users.map(renderRow));
      l.offset += users.length;
      l.total = total;
      l.hasMore = total !== null ? l.offset < total : users.length === PAGE_SIZE;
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

  // ---- filters ------------------------------------------------------------------------

  let searchTimer = null;
  filters.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const value = filters.search.value.trim();
      if (value === state.search) return;
      state.search = value;
      loadList({ reset: true });
    }, SEARCH_DELAY_MS);
  });

  filters.role.addEventListener("change", () => loadList({ reset: true }));
  filters.status.addEventListener("change", () => loadList({ reset: true }));

  $("user-filters").addEventListener("submit", (event) => {
    event.preventDefault(); // Enter in the search box: search right away
    clearTimeout(searchTimer);
    state.search = filters.search.value.trim();
    loadList({ reset: true });
  });

  // ---- role, enable/disable ---------------------------------------------------------------

  async function changeRole(u, select) {
    const next = select.value;
    if (next === u.role) return;

    if (!window.confirm(`Change ${displayName(u)}'s role from ${u.role} to ${next}?`)) {
      select.value = u.role;
      return;
    }

    select.disabled = true;
    hideAlert();
    showNote("");
    try {
      const resp = await request("PATCH", `/admin/users/${encodeURIComponent(u.id)}/role`, { role: next });
      const updated = resp?.id !== undefined ? normalizeUser(resp) : { ...u, role: next };
      replaceRow(updated);
      rowFor(u.id)?.querySelector("select")?.focus();
      showNote(`${displayName(u)} is now ${updated.role}.`);
    } catch (err) {
      select.value = u.role;
      select.disabled = false;
      showAlert(`Couldn't change the role of ${displayName(u)}: ${err.message}`);
    }
  }

  async function setActive(u, active) {
    const resp = await request("PATCH", `/admin/users/${encodeURIComponent(u.id)}`, { [ACTIVE_KEY]: active });
    return resp?.id !== undefined ? normalizeUser(resp) : { ...u, active };
  }

  async function toggleActive(u, button) {
    const next = !u.active;
    button.disabled = true;
    hideAlert();
    showNote("");
    try {
      replaceRow(await setActive(u, next));
      rowFor(u.id)?.querySelector('[role="switch"]')?.focus();
      showNote(`${displayName(u)}'s account is now ${next ? "active" : "disabled"}.`);
    } catch (err) {
      button.disabled = false;
      showAlert(`Couldn't ${next ? "enable" : "disable"} the account of ${displayName(u)}: ${err.message}`);
    }
  }

  // ---- delete ---------------------------------------------------------------------------

  async function removeUser(u, button) {
    if (!window.confirm(`Delete ${displayName(u)}? This can't be undone.`)) return;
    showNote("");
    hideAlert();
    button.disabled = true;

    try {
      await request("DELETE", `/admin/users/${encodeURIComponent(u.id)}`);
      rowFor(u.id)?.remove();
      state.items.delete(String(u.id));
      if (state.list.total !== null) state.list.total -= 1;
      state.list.offset = Math.max(0, state.list.offset - 1);
      updateChrome();
      showNote(`Deleted ${displayName(u)}.`);
    } catch (err) {
      button.disabled = false;
      // 409: the user has orders. Disabling the account is the way out.
      showAlert(`Can't delete ${displayName(u)}: ${err.message}`, { user: u, canDisable: u.active });
    }
  }

  $("user-disable").addEventListener("click", async () => {
    const u = state.conflict;
    if (!u) return;
    const button = $("user-disable");
    button.disabled = true;
    try {
      replaceRow(await setActive(u, false));
      hideAlert();
      showNote(`${displayName(u)}'s account is now disabled.`);
    } catch (err) {
      showAlert(`Couldn't disable the account of ${displayName(u)}: ${err.message}`, { user: u, canDisable: true });
    } finally {
      button.disabled = false;
    }
  });

  // ---- edit name and email ----------------------------------------------------------------

  function setFieldError(key, text) {
    errs[key].textContent = text;
    errs[key].hidden = !text;
    if (key !== "form") {
      if (text) f[key].setAttribute("aria-invalid", "true");
      else f[key].removeAttribute("aria-invalid");
    }
  }

  const clearErrors = () => Object.keys(errs).forEach((key) => setFieldError(key, ""));
  for (const key of ["name", "email"]) f[key].addEventListener("input", () => setFieldError(key, ""));

  function setBusy(busy) {
    state.busy = busy;
    for (const control of form.elements) control.disabled = busy;
    $("ud-save").textContent = busy ? "Saving…" : "Save";
  }

  function openDialog(u) {
    state.editing = u;
    form.reset();
    clearErrors();
    $("user-dialog-title").textContent = `Edit ${displayName(u)}`;
    f.name.value = u.name;
    f.email.value = u.email;
    dialog.showModal();
  }

  function showServerError(err) {
    if (err.status === 409) {
      setFieldError("email", err.message); // the email belongs to another account
      f.email.focus();
      return;
    }
    let handled = false;
    if (Array.isArray(err.detail)) {
      for (const d of err.detail) {
        const key = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
        if (key === "name" || key === "email") {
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

    const values = { name: f.name.value.trim(), email: f.email.value.trim() };
    let first = null;
    if (!values.name) {
      setFieldError("name", "Enter a name.");
      first = f.name;
    }
    if (!/^\S+@\S+\.\S+$/.test(values.email)) {
      setFieldError("email", "Enter a valid email address.");
      first ??= f.email;
    }
    if (first) return first.focus();

    const u = state.editing;
    const changes = {};
    if (values.name !== u.name) changes.name = values.name;
    if (values.email !== u.email) changes.email = values.email;
    if (Object.keys(changes).length === 0) {
      setFieldError("form", "There is nothing to save: no changes were made.");
      return;
    }

    setBusy(true);
    try {
      const resp = await request("PATCH", `/admin/users/${encodeURIComponent(u.id)}`, changes);
      replaceRow(resp?.id !== undefined ? normalizeUser(resp) : { ...u, ...changes });
      setBusy(false);
      dialog.close();
      showNote(`Saved ${values.name}.`);
    } catch (err) {
      setBusy(false);
      showServerError(err);
    }
  });

  $("ud-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (state.busy) event.preventDefault(); // not in the middle of a save
  });

  return {
    load() {
      if (state.loaded) return;
      state.loaded = true;
      loadList({ reset: true });
    },
  };
}
