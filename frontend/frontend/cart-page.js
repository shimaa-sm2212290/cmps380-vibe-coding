import { ApiError, request } from "./api.js";
import { requireAuth } from "./auth.js";
import { clearCoupon, getCoupon, saveCoupon, setCartCount } from "./cart.js";
import { formatMoney } from "./format.js";
import { itemImage } from "./media.js";
import { mountNav } from "./nav.js";
import { setStatus } from "./ui.js";

mountNav();

const MAX_QTY = 99;
const MAX_NOTES = 500;
const LAST_ORDER_KEY = "last_order";
const PLACE_ORDER_LABEL = "Place order";

const $ = (id) => document.getElementById(id);
const els = {
  heading: $("cart-heading"),
  status: $("cart-status"),
  alert: $("cart-alert"),
  empty: $("cart-empty"),
  cart: $("cart"),
  lines: $("cart-lines"),
  clear: $("clear-btn"),
  couponForm: $("coupon-form"),
  couponInput: $("coupon-code"),
  couponBtn: $("coupon-btn"),
  couponApplied: $("coupon-applied"),
  couponAppliedText: $("coupon-applied-text"),
  couponRemove: $("coupon-remove"),
  couponMsg: $("coupon-msg"),
  subtotal: $("subtotal"),
  discountRow: $("discount-row"),
  discount: $("discount"),
  total: $("total"),
  placeOrder: $("place-order"),
  orderError: $("order-error"),
  error: $("cart-error"),
};

const state = {
  cart: null,
  coupon: getCoupon(), // code applied and remembered for checkout
  focusKey: null, // control to refocus after a re-render, e.g. "12:plus"
  placing: false, // true while POST /orders runs (and after it succeeds)
};

// ---- API ----------------------------------------------------------------------

// The one place that maps the API cart shape to what the page uses.
function normalizeCart(data) {
  const lines = (data.items ?? data.lines ?? []).map((l) => {
    const quantity = Number(l.quantity) || 1;
    const unitPrice = Number(l.unit_price ?? l.price) || 0;
    return {
      id: l.id,
      menuItemId: l.menu_item_id ?? l.item_id,
      name: l.name,
      imageUrl: l.image_url,
      notes: l.notes ?? "",
      quantity,
      unitPrice,
      lineTotal: Number(l.line_total ?? l.total ?? unitPrice * quantity),
      available: l.is_available ?? l.available ?? true,
    };
  });
  const subtotal = Number(data.subtotal) || 0;
  const discount = Number(data.discount) || 0;
  return {
    lines,
    subtotal,
    discount,
    total: Number(data.total ?? subtotal - discount),
    itemCount: Number(data.item_count ?? lines.reduce((n, l) => n + l.quantity, 0)),
    couponMessage: data.coupon_message ?? data.coupon?.message ?? "",
  };
}

function fetchCart(couponCode) {
  return request("GET", "/cart", undefined, { query: { coupon_code: couponCode || undefined } });
}

// A 4xx on GET /cart that is not an auth problem means the coupon was rejected.
function isCouponError(err) {
  return err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 403;
}

// Loads the cart with the remembered coupon. If that coupon no longer works
// (expired, used up, ...) it is forgotten and the server's message is shown.
async function refresh() {
  const stored = state.coupon;
  let rejected = null;
  let data;
  try {
    data = await fetchCart(stored);
  } catch (err) {
    if (!(stored && isCouponError(err))) throw err;
    rejected = err.message;
    clearCoupon();
    state.coupon = null;
    data = await fetchCart(null);
  }
  state.cart = normalizeCart(data);
  setCartCount(state.cart.itemCount);
  render();
  if (rejected) showCouponMsg(rejected, true);
}

// ---- rendering ------------------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function clampQty(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(MAX_QTY, n);
}

function renderLine(line) {
  const li = el("li", "line" + (line.available ? "" : " line--unavailable"));
  li.dataset.lineId = line.id;

  const media = el("div", "line__media");
  media.append(itemImage(line.imageUrl, line.name));

  // main column: name, notes, error
  const main = el("div", "line__main");
  const title = el("h2", "line__name");
  if (line.menuItemId !== undefined) {
    const link = el("a", "", line.name);
    link.href = `item.html?id=${encodeURIComponent(line.menuItemId)}`;
    title.append(link);
  } else {
    title.textContent = line.name;
  }
  main.append(title);
  if (!line.available) main.append(el("p", "line__flag", "No longer available"));

  const notesId = `notes-${line.id}`;
  const notesLabel = el("label", "line__label", "Notes");
  notesLabel.htmlFor = notesId;
  const notes = el("textarea", "line__notes");
  notes.id = notesId;
  notes.rows = 2;
  notes.maxLength = MAX_NOTES;
  notes.value = line.notes;
  notes.addEventListener("change", () => {
    const value = notes.value.trim();
    if (value === line.notes.trim()) return;
    runLine(line.id, () => patch(line.id, { notes: value || null })); // empty -> null
  });
  main.append(notesLabel, notes, el("p", "form__error line__error", ""));
  main.lastChild.hidden = true;
  main.lastChild.setAttribute("role", "alert");

  // side column: unit price, stepper, total, remove
  const side = el("div", "line__side");
  side.append(el("span", "muted", `${formatMoney(line.unitPrice)} each`));

  const stepper = el("div", "stepper");
  stepper.setAttribute("role", "group");
  stepper.setAttribute("aria-label", `Quantity of ${line.name}`);

  const minus = el("button", "stepper__btn", "−");
  minus.type = "button";
  minus.dataset.focus = `${line.id}:minus`;
  minus.setAttribute("aria-label", `Decrease quantity of ${line.name}`);
  minus.disabled = line.quantity <= 1 || !line.available;

  const qty = el("input");
  qty.type = "number";
  qty.min = "1";
  qty.max = String(MAX_QTY);
  qty.value = String(line.quantity);
  qty.inputMode = "numeric";
  qty.dataset.focus = `${line.id}:qty`;
  qty.setAttribute("aria-label", `Quantity of ${line.name}`);
  qty.disabled = !line.available;

  const plus = el("button", "stepper__btn", "+");
  plus.type = "button";
  plus.dataset.focus = `${line.id}:plus`;
  plus.setAttribute("aria-label", `Increase quantity of ${line.name}`);
  plus.disabled = line.quantity >= MAX_QTY || !line.available;

  const changeQty = (next, key) => {
    const q = clampQty(next);
    qty.value = String(q);
    if (q === line.quantity) return;
    state.focusKey = key;
    runLine(line.id, () => patch(line.id, { quantity: q }));
  };
  minus.addEventListener("click", () => changeQty(line.quantity - 1, minus.dataset.focus));
  plus.addEventListener("click", () => changeQty(line.quantity + 1, plus.dataset.focus));
  qty.addEventListener("change", () => changeQty(qty.value, qty.dataset.focus));
  stepper.append(minus, qty, plus);

  const remove = el("button", "btn btn--quiet", "Remove");
  remove.type = "button";
  remove.setAttribute("aria-label", `Remove ${line.name} from the cart`);
  remove.addEventListener("click", async () => {
    const ok = await runLine(line.id, () => request("DELETE", `/cart/items/${encodeURIComponent(line.id)}`));
    if (ok) els.heading.focus();
  });

  side.append(stepper, el("strong", "line__total", formatMoney(line.lineTotal)), remove);

  li.append(media, main, side);
  return li;
}

function render() {
  const { cart } = state;
  setStatus(els.status, "");
  els.error.hidden = true;

  const unavailable = cart.lines.filter((l) => !l.available);
  if (unavailable.length) {
    const names = unavailable.map((l) => l.name).join(", ");
    els.alert.textContent =
      unavailable.length === 1
        ? `${names} is no longer available. Remove it from your cart to check out.`
        : `These items are no longer available: ${names}. Remove them from your cart to check out.`;
    els.alert.hidden = false;
  } else {
    els.alert.hidden = true;
  }

  const isEmpty = cart.lines.length === 0;
  els.empty.hidden = !isEmpty;
  els.cart.hidden = isEmpty;
  if (isEmpty) return;

  els.lines.replaceChildren(...cart.lines.map(renderLine));

  els.subtotal.textContent = formatMoney(cart.subtotal);
  els.discountRow.hidden = !(cart.discount > 0);
  els.discount.textContent = `−${formatMoney(cart.discount)}`;
  els.total.textContent = formatMoney(cart.total);

  els.couponForm.hidden = Boolean(state.coupon);
  els.couponApplied.hidden = !state.coupon;
  if (state.coupon) els.couponAppliedText.textContent = `Coupon ${state.coupon} applied`;

  if (state.focusKey) {
    els.lines.querySelector(`[data-focus="${CSS.escape(state.focusKey)}"]`)?.focus();
    state.focusKey = null;
  }
}

function showCouponMsg(text, isError) {
  els.couponMsg.textContent = text;
  els.couponMsg.hidden = !text;
  els.couponMsg.classList.toggle("coupon__msg--error", Boolean(isError));
  els.couponMsg.setAttribute("role", isError ? "alert" : "status");
}

// ---- line updates ----------------------------------------------------------------

const lineEl = (id) => els.lines.querySelector(`[data-line-id="${CSS.escape(String(id))}"]`);

function setLineBusy(li, busy) {
  if (!li) return;
  li.setAttribute("aria-busy", String(busy));
  for (const field of li.querySelectorAll("button, input, textarea")) field.disabled = busy;
}

function patch(id, body) {
  return request("PATCH", `/cart/items/${encodeURIComponent(id)}`, body);
}

// Runs `work`, then reloads the cart so line and summary totals come from the server.
async function runLine(id, work) {
  setLineBusy(lineEl(id), true);
  try {
    await work();
    await refresh();
    return true;
  } catch (err) {
    state.focusKey = null;
    try {
      await refresh(); // put the controls back to what the server has
    } catch {
      /* keep what is on screen */
    }
    const li = lineEl(id);
    const target = li?.querySelector(".line__error") ?? els.error;
    target.textContent = err.message;
    target.hidden = false;
    return false;
  }
}

// ---- events ----------------------------------------------------------------------

els.clear.addEventListener("click", async () => {
  if (!window.confirm("Remove all items from your cart?")) return;
  els.clear.disabled = true;
  try {
    await request("DELETE", "/cart");
    clearCoupon();
    state.coupon = null;
    showCouponMsg("");
    await refresh();
    els.heading.focus();
  } catch (err) {
    els.error.textContent = err.message;
    els.error.hidden = false;
  } finally {
    els.clear.disabled = false;
  }
});

els.couponForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = els.couponInput.value.trim();
  if (!code) {
    showCouponMsg("Enter a coupon code.", true);
    els.couponInput.focus();
    return;
  }

  els.couponBtn.disabled = true;
  els.couponInput.disabled = true;
  try {
    // Preview only: the server prices the cart with this code.
    const data = normalizeCart(await fetchCart(code));
    state.cart = data;
    state.coupon = code;
    saveCoupon(code); // remembered for checkout
    setCartCount(data.itemCount);
    els.couponInput.value = "";
    render();
    showCouponMsg(data.couponMessage || `Coupon ${code} applied.`, false);
  } catch (err) {
    // invalid, inactive, expired or used up: show the server's message
    showCouponMsg(err.message, true);
  } finally {
    els.couponBtn.disabled = false;
    els.couponInput.disabled = false;
    if (!els.couponForm.hidden) els.couponInput.focus();
  }
});

els.couponRemove.addEventListener("click", async () => {
  clearCoupon();
  state.coupon = null;
  showCouponMsg("");
  try {
    await refresh();
    els.couponInput.focus();
  } catch (err) {
    els.error.textContent = err.message;
    els.error.hidden = false;
  }
});

function showOrderError(message) {
  els.orderError.textContent = message;
  els.orderError.hidden = false;
  els.orderError.scrollIntoView({ block: "nearest" });
}

els.placeOrder.addEventListener("click", async () => {
  if (state.placing) return; // never send two orders
  state.placing = true;
  els.orderError.hidden = true;
  els.placeOrder.disabled = true;
  els.placeOrder.textContent = "Placing order…";
  els.cart.inert = true; // no edits to the cart while the order is sent

  try {
    // The previewed coupon code, or no body at all.
    const body = state.coupon ? { coupon_code: state.coupon } : undefined;
    const order = await request("POST", "/orders", body);

    try {
      sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
    } catch {
      /* the confirmation page falls back to GET /orders/{id} */
    }
    clearCoupon();
    state.coupon = null;
    setCartCount(0);

    const id = order?.id ?? order?.order_id;
    window.location.assign(
      id !== undefined && id !== null ? `order-confirmation.html?id=${encodeURIComponent(id)}` : "order-confirmation.html"
    );
    // Stay disabled while the browser navigates.
  } catch (err) {
    state.placing = false;
    els.cart.inert = false;
    els.placeOrder.disabled = false;
    els.placeOrder.textContent = PLACE_ORDER_LABEL;

    // Empty cart, unavailable items, bad coupon...: show the server's message and
    // reload the cart so what is on screen matches the server.
    if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
      try {
        await refresh();
      } catch {
        /* keep what is on screen */
      }
    }
    showOrderError(err.message);
  }
});

// Coming back with the browser's Back button after ordering: show the current cart.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) window.location.reload();
});

// ---- start -----------------------------------------------------------------------

async function init() {
  try {
    await refresh();
  } catch (err) {
    setStatus(els.status, err.message);
  }
}

if (requireAuth()) init();
