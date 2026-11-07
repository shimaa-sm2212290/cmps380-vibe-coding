import { request } from "./api.js";
import { requireRole } from "./guard.js";
import { formatMoney } from "./format.js";
import { itemImage } from "./media.js";
import { initCoupons } from "./admin-coupons.js";
import { initOrders } from "./admin-orders.js";
import { initStats } from "./admin-stats.js";
import { initUsers } from "./admin-users.js";
import { mountNav } from "./nav.js";
import { setStatus } from "./ui.js";
import { toast } from "./toast.js";

mountNav();

const PAGE_SIZE = 20;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Name of the availability field when writing to /menu.
const AVAILABLE_KEY = "is_available";

const $ = (id) => document.getElementById(id);
const rows = $("admin-rows");
const statusEl = $("admin-status");
const noteEl = $("admin-note");
const alertBox = $("admin-alert");
const moreBtn = $("load-more");
const dialog = $("item-dialog");
const form = $("item-form");

const f = {
  name: $("f-name"),
  description: $("f-description"),
  category: $("f-category"),
  price: $("f-price"),
  available: $("f-available"),
  file: $("picture-file"),
};
const errs = { name: $("f-name-error"), price: $("f-price-error"), picture: $("picture-error"), form: $("form-error") };

const state = {
  items: new Map(), // id -> item, for what is on screen
  list: { offset: 0, loading: false, hasMore: false, run: 0 },
  editing: null, // item being edited, or null when creating
  file: null, // picture chosen but not uploaded yet
  previewUrl: null,
  busy: false,
  dirty: false, // an item was created, so the list needs a reload when the dialog closes
  conflict: null, // item whose delete returned 409
};

// ---- helpers ----------------------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

// The one place that maps the API item shape to what the page uses.
function normalizeItem(data) {
  return {
    id: data.id,
    name: data.name ?? "",
    description: data.description ?? "",
    category: String(data.category ?? "").toLowerCase(),
    price: Number(data.price) || 0,
    imageUrl: data.image_url ?? null,
    available: data.is_available ?? data.available ?? true,
  };
}

// ...and back: partial normalized fields -> request body.
function toApi(partial) {
  const body = {};
  for (const [key, value] of Object.entries(partial)) {
    body[key === "available" ? AVAILABLE_KEY : key] = value;
  }
  return body;
}

const fetchItem = async (id) => normalizeItem(await request("GET", `/menu/${encodeURIComponent(id)}`));

function showNote(text) {

  if (text) toast(text, { type: "success" }); // "" just means "clear", which a toast does by itself

}

function showAlert(text, { item = null, canMarkUnavailable = false } = {}) {
  $("admin-alert-text").textContent = text;
  $("mark-unavailable").hidden = !canMarkUnavailable;
  state.conflict = canMarkUnavailable ? item : null;
  alertBox.hidden = false;
}

function hideAlert() {
  alertBox.hidden = true;
  state.conflict = null;
}

$("alert-dismiss").addEventListener("click", hideAlert);

// ---- the list --------------------------------------------------------------------------

function renderRow(item) {
  const tr = el("tr");
  tr.dataset.id = item.id;

  const th = el("th");
  th.scope = "row";
  const box = el("div", "admin-item");
  const thumb = el("div", "admin-thumb");
  thumb.append(itemImage(item.imageUrl, ""));
  const text = el("div", "admin-item__text");
  text.append(el("strong", "", item.name));
  if (item.description) text.append(el("span", "muted admin-item__desc", item.description));
  box.append(thumb, text);
  th.append(box);

  const status = el("td");
  status.append(el("span", `status ${item.available ? "status--ready" : "status--completed"}`, item.available ? "Available" : "Unavailable"));

  const actions = el("td");
  const group = el("div", "admin-actions");
  const edit = el("button", "btn btn--quiet btn--small", "Edit");
  edit.type = "button";
  edit.setAttribute("aria-label", `Edit ${item.name}`);
  edit.addEventListener("click", () => openDialog(state.items.get(String(item.id)) ?? item));
  const del = el("button", "btn btn--quiet btn--small", "Delete");
  del.type = "button";
  del.setAttribute("aria-label", `Delete ${item.name}`);
  del.addEventListener("click", () => removeItem(state.items.get(String(item.id)) ?? item, del));
  group.append(edit, del);
  actions.append(group);

  tr.append(th, el("td", "", capitalize(item.category) || "—"), el("td", "", formatMoney(item.price)), status, actions);
  return tr;
}

const rowFor = (id) => rows.querySelector(`[data-id="${CSS.escape(String(id))}"]`);

function replaceRow(item) {
  state.items.set(String(item.id), item);
  rowFor(item.id)?.replaceWith(renderRow(item));
}

function updateListChrome() {
  const count = rows.children.length;
  $("table-wrap").hidden = count === 0;
  moreBtn.hidden = !state.list.hasMore;
  moreBtn.disabled = state.list.loading;
  moreBtn.textContent = state.list.loading ? "Loading…" : "Load more";
  if (state.list.loading && count === 0) setStatus(statusEl, "Loading the menu…");
  else if (count === 0) setStatus(statusEl, "There are no menu items yet. Use New item to add the first one.");
  else setStatus(statusEl, `${count} ${count === 1 ? "item" : "items"} shown.`);
}

async function loadList({ reset = false } = {}) {
  const l = state.list;
  if (reset) {
    l.offset = 0;
    l.hasMore = false;
    rows.replaceChildren();
    state.items.clear();
  } else if (l.loading) {
    return;
  }

  const run = ++l.run;
  l.loading = true;
  updateListChrome();

  try {
    // No availability filter: unavailable items are included.
    const data = await request("GET", "/menu", undefined, { query: { limit: PAGE_SIZE, offset: l.offset } });
    if (run !== l.run) return;

    const raw = Array.isArray(data) ? data : data?.items ?? [];
    const total = Array.isArray(data) ? null : data?.total ?? null;
    const items = raw.map(normalizeItem);
    for (const item of items) state.items.set(String(item.id), item);
    rows.append(...items.map(renderRow));
    l.offset += items.length;
    l.hasMore = total !== null ? l.offset < total : items.length === PAGE_SIZE;
  } catch (err) {
    if (run === l.run) {
      if (err.status === 403) return showNoAccess();
      setStatus(statusEl, err.message);
    }
    return;
  } finally {
    if (run === l.run) {
      l.loading = false;
      updateListChrome();
    }
  }
}

moreBtn.addEventListener("click", () => loadList());

// ---- delete / mark unavailable --------------------------------------------------------

async function removeItem(item, button) {
  if (!window.confirm(`Delete "${item.name}"? This can't be undone.`)) return;
  showNote("");
  hideAlert();
  button.disabled = true;

  try {
    await request("DELETE", `/menu/${encodeURIComponent(item.id)}`);
    rowFor(item.id)?.remove();
    state.items.delete(String(item.id));
    updateListChrome();
    showNote(`Deleted "${item.name}".`);
  } catch (err) {
    button.disabled = false;
    if (err.status === 409) {
      // The server explains why (for example: it is in existing orders) and suggests hiding it instead.
      showAlert(`Can't delete "${item.name}": ${err.message}`, { item, canMarkUnavailable: item.available });
    } else {
      showAlert(`Couldn't delete "${item.name}": ${err.message}`);
    }
  }
}

$("mark-unavailable").addEventListener("click", async () => {
  const item = state.conflict;
  if (!item) return;
  const button = $("mark-unavailable");
  button.disabled = true;
  try {
    const resp = await request("PATCH", `/menu/${encodeURIComponent(item.id)}`, { [AVAILABLE_KEY]: false });
    replaceRow(resp?.id !== undefined ? normalizeItem(resp) : { ...item, available: false });
    hideAlert();
    showNote(`"${item.name}" is now unavailable.`);
  } catch (err) {
    showAlert(`Couldn't mark "${item.name}" unavailable: ${err.message}`, { item, canMarkUnavailable: true });
  } finally {
    button.disabled = false;
  }
});

// ---- the item dialog: fields ------------------------------------------------------------

function setFieldError(key, text) {
  const node = errs[key];
  node.textContent = text;
  node.hidden = !text;
  const input = key === "picture" ? f.file : f[key];
  if (input && key !== "form") {
    if (text) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
}

function clearErrors() {
  for (const key of Object.keys(errs)) setFieldError(key, "");
}

// "12", "12.5", "12,50" -> number with at most two decimals, or null.
function parsePrice(text) {
  const value = text.trim().replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? Math.round(n * 100) / 100 : null;
}

f.price.addEventListener("blur", () => {
  const price = parsePrice(f.price.value);
  if (price !== null) f.price.value = price.toFixed(2);
});
f.name.addEventListener("input", () => setFieldError("name", ""));
f.price.addEventListener("input", () => setFieldError("price", ""));

function collect() {
  const values = {
    name: f.name.value.trim(),
    description: f.description.value.trim(),
    category: f.category.value,
    price: parsePrice(f.price.value),
    available: f.available.checked,
  };
  let firstBad = null;
  if (!values.name) {
    setFieldError("name", "Enter a name.");
    firstBad = f.name;
  }
  if (values.price === null) {
    setFieldError("price", "Enter a price above 0 with up to two decimals, for example 12.50.");
    firstBad ??= f.price;
  }
  if (firstBad) {
    firstBad.focus();
    return null;
  }
  return values;
}

function diff(values, item) {
  const changes = {};
  if (values.name !== item.name) changes.name = values.name;
  if (values.description !== item.description) changes.description = values.description;
  if (values.category !== item.category) changes.category = values.category;
  if (Math.round(values.price * 100) !== Math.round(item.price * 100)) changes.price = values.price;
  if (values.available !== item.available) changes.available = values.available;
  return changes;
}

// 422: show the message by the field it names; anything else goes under the form.
function showFieldErrors(err) {
  if (err.status === 409) {
    setFieldError("name", err.message);
    f.name.focus();
    return;
  }
  let handled = false;
  if (Array.isArray(err.detail)) {
    for (const d of err.detail) {
      const key = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
      if (key === "name" || key === "price") {
        setFieldError(key, d.msg);
        handled = true;
      }
    }
  }
  if (!handled) setFieldError("form", err.message);
  else form.querySelector('[aria-invalid="true"]')?.focus();
}

// ---- the item dialog: picture ------------------------------------------------------------

function revokePreview() {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state.previewUrl = null;
}

function updatePicture() {
  const preview = $("picture-preview");
  preview.replaceChildren(itemImage(state.file ? state.previewUrl : state.editing?.imageUrl, state.file ? "Selected picture" : state.editing?.name ?? ""));

  const remove = $("picture-remove");
  if (state.file) {
    remove.hidden = false;
    remove.textContent = "Discard new picture";
  } else if (state.editing?.imageUrl) {
    remove.hidden = false;
    remove.textContent = "Remove picture";
  } else {
    remove.hidden = true;
  }
}

f.file.addEventListener("change", () => {
  setFieldError("picture", "");
  const file = f.file.files[0];
  if (!file) return;

  if (!IMAGE_TYPES.includes(file.type)) {
    setFieldError("picture", "Choose a JPEG, PNG or WebP picture.");
    f.file.value = "";
    return;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    setFieldError("picture", "That picture is larger than 5 MB. Choose a smaller one.");
    f.file.value = "";
    return;
  }
  revokePreview();
  state.file = file;
  state.previewUrl = URL.createObjectURL(file);
  updatePicture();
});

function uploadMessage(err) {
  if (err.status === 413) return "That picture is too large. The maximum size is 5 MB.";
  if (err.status === 415) return "That file type isn't supported. Use a JPEG, PNG or WebP picture.";
  return err.message;
}

$("picture-remove").addEventListener("click", async () => {
  setFieldError("picture", "");

  if (state.file) {
    // Only a pending choice: nothing has been sent yet.
    state.file = null;
    f.file.value = "";
    revokePreview();
    updatePicture();
    return;
  }

  const item = state.editing;
  if (!item || !window.confirm("Remove this item's picture?")) return;

  setBusy(true);
  try {
    await request("DELETE", `/menu/${encodeURIComponent(item.id)}/image`);
    state.editing = await fetchItem(item.id);
    replaceRow(state.editing);
    updatePicture();
  } catch (err) {
    setFieldError("picture", err.message);
  } finally {
    setBusy(false);
  }
});

async function uploadPicture(id, file) {
  const body = new FormData();
  body.append("file", file);
  return request("POST", `/menu/${encodeURIComponent(id)}/image`, body);
}

// ---- the item dialog: open, save, close ----------------------------------------------

function setBusy(busy) {
  state.busy = busy;
  for (const control of form.elements) control.disabled = busy;
  $("save-btn").textContent = busy ? "Saving…" : "Save";
}

function openDialog(item) {
  state.editing = item;
  state.file = null;
  state.dirty = false;
  revokePreview();
  form.reset();
  clearErrors();

  $("dialog-title").textContent = item ? "Edit item" : "New item";
  f.name.value = item?.name ?? "";
  f.description.value = item?.description ?? "";
  f.category.value = item?.category === "drink" ? "drink" : "food";
  f.price.value = item ? item.price.toFixed(2) : "";
  f.available.checked = item ? item.available : true;
  updatePicture();

  dialog.showModal();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearErrors();

  const values = collect();
  if (!values) return;

  const creating = !state.editing;
  const partial = creating ? values : diff(values, state.editing);
  if (!creating && Object.keys(partial).length === 0 && !state.file) {
    setFieldError("form", "There is nothing to save: no changes were made.");
    return;
  }

  setBusy(true);
  let stage = "fields";
  try {
    if (creating) {
      const body = toApi(partial);
      if (!body.description) delete body.description;
      const created = await request("POST", "/menu", body);
      if (created?.id === undefined) throw new Error("The server did not return the new item.");
      state.editing = normalizeItem(created);
      state.dirty = true; // reload the list when the dialog closes
      $("dialog-title").textContent = "Edit item"; // a retry now edits it instead of creating a second one
    } else if (Object.keys(partial).length) {
      const updated = await request("PATCH", `/menu/${encodeURIComponent(state.editing.id)}`, toApi(partial));
      state.editing = updated?.id !== undefined ? normalizeItem(updated) : { ...state.editing, ...partial };
      replaceRow(state.editing);
    }

    if (state.file) {
      stage = "picture";
      await uploadPicture(state.editing.id, state.file);
      state.file = null;
      f.file.value = "";
      revokePreview();
      state.editing = await fetchItem(state.editing.id); // picks up the new image_url
      replaceRow(state.editing);
    }

    const saved = state.editing;
    showNote(`${creating ? "Created" : "Saved"} "${saved.name}".`);
    setBusy(false);
    dialog.close();
  } catch (err) {
    setBusy(false);
    if (stage === "picture") {
      setFieldError("picture", uploadMessage(err));
      setFieldError("form", `${creating ? "The item was created" : "Your changes were saved"}, but the picture wasn't uploaded.`);
      updatePicture();
    } else {
      showFieldErrors(err);
    }
  }
});

$("cancel-btn").addEventListener("click", () => dialog.close());

// Don't let Escape close the dialog in the middle of a save.
dialog.addEventListener("cancel", (event) => {
  if (state.busy) event.preventDefault();
});

dialog.addEventListener("close", () => {
  revokePreview();
  state.file = null;
  if (state.dirty) {
    state.dirty = false;
    loadList({ reset: true }); // a new item was created: show it in the server's order
  }
});

$("new-btn").addEventListener("click", () => {
  showNote("");
  hideAlert();
  openDialog(null);
});

// ---- tabs: Menu / Coupons ---------------------------------------------------------------

const tabButtons = [...document.querySelectorAll("#admin-tabs [role=tab]")];
const ADMIN_TABS = tabButtons.map((b) => b.dataset.tab); // same order as the buttons
const coupons = initCoupons({ onNoAccess: showNoAccess });
const users = initUsers({ onNoAccess: showNoAccess });
const orders = initOrders({ onNoAccess: showNoAccess });
const stats = initStats({ onNoAccess: showNoAccess });
let menuLoaded = false;

function selectAdminTab(name, { focus = false } = {}) {
  for (const button of tabButtons) {
    const selected = button.dataset.tab === name;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    $(`panel-${button.dataset.tab}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
  window.history.replaceState(null, "", `#${name}`);

  if (name === "menu" && !menuLoaded) {
    menuLoaded = true;
    loadList({ reset: true });
  }
  if (name === "coupons") coupons.load();
  if (name === "users") users.load();
  if (name === "orders") orders.load();
  if (name === "stats") stats.load();
}

for (const button of tabButtons) {
  button.addEventListener("click", () => selectAdminTab(button.dataset.tab));
}

$("admin-tabs").addEventListener("keydown", (event) => {
  const current = tabButtons.findIndex((b) => b.getAttribute("aria-selected") === "true");
  let target = null;
  if (event.key === "ArrowRight") target = ADMIN_TABS[(current + 1) % ADMIN_TABS.length];
  else if (event.key === "ArrowLeft") target = ADMIN_TABS[(current - 1 + ADMIN_TABS.length) % ADMIN_TABS.length];
  else if (event.key === "Home") target = ADMIN_TABS[0];
  else if (event.key === "End") target = ADMIN_TABS[ADMIN_TABS.length - 1];
  if (!target) return;
  event.preventDefault();
  selectAdminTab(target, { focus: true });
});

// ---- start ------------------------------------------------------------------------------

function showNoAccess() {
  $("admin").hidden = true;
  $("no-access").hidden = false;
}

// Guests go to login; customers and staff go back to the menu (see guard.js).
if (requireRole(["admin"])) {
  $("admin").hidden = false;
  const fromHash = window.location.hash.slice(1);
  selectAdminTab(ADMIN_TABS.includes(fromHash) ? fromHash : "menu");
}
