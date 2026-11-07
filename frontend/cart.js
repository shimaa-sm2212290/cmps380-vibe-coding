import { request } from "./api.js";
import { CART_COUNT_KEY, COUPON_KEY, isLoggedIn, redirectToLogin } from "./auth.js";

const CART_EVENT = "cart:changed";

// Number of items in the server-side cart, as last reported by the API.
export function cartCount() {
  try {
    return Number(localStorage.getItem(CART_COUNT_KEY)) || 0;
  } catch {
    return 0;
  }
}

// Call with the `item_count` from any cart response to refresh the nav badge.
export function setCartCount(count) {
  try {
    localStorage.setItem(CART_COUNT_KEY, String(Math.max(0, Number(count) || 0)));
  } catch {
    /* ignore: storage unavailable */
  }
  window.dispatchEvent(new Event(CART_EVENT));
}

// Calls `callback` when the count changes here or in another tab.
export function onCartChange(callback) {
  window.addEventListener(CART_EVENT, callback);
  window.addEventListener("storage", (e) => {
    if (e.key === CART_COUNT_KEY || e.key === null) callback();
  });
}

/**
 * Add an item to the cart (POST /cart/items) and update the badge.
 * Guests are sent to the login page and come back afterwards; in that case
 * this resolves to null and nothing is sent.
 * Throws ApiError on failure.
 */
export async function addToCart(menuItemId, quantity = 1, notes) {
  if (!isLoggedIn()) {
    redirectToLogin();
    return null;
  }
  const data = await request("POST", "/cart/items", {
    menu_item_id: menuItemId,
    quantity,
    notes: notes || undefined,
  });
  if (typeof data?.item_count === "number") setCartCount(data.item_count);
  return data;
}

// The coupon code the user applied on the cart page; checkout should send it along.
export function getCoupon() {
  try {
    return localStorage.getItem(COUPON_KEY) || null;
  } catch {
    return null;
  }
}

export function saveCoupon(code) {
  try {
    localStorage.setItem(COUPON_KEY, code);
  } catch {
    /* ignore */
  }
}

export function clearCoupon() {
  try {
    localStorage.removeItem(COUPON_KEY);
  } catch {
    /* ignore */
  }
}
