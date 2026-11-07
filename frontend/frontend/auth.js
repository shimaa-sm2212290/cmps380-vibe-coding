import { queueToast } from "./toast.js";

// Session storage: token + user in localStorage.

const TOKEN_KEY = "auth_token";
const USER_KEY = "auth_user";

// Last known cart item count (written by cart.js, cleared with the session).
export const CART_COUNT_KEY = "cart_count";

// Coupon code applied on the cart page, reused at checkout (cleared with the session).
export const COUPON_KEY = "cart_coupon";

export const LOGIN_PAGE = "login.html";
const AUTH_PAGES = [LOGIN_PAGE, "register.html"];

// Page the user lands on after logging in when there is nowhere to return to.
export const MENU_PAGE = "menu.html";

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked or unavailable
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore: private mode / quota */
  }
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function getToken() {
  return safeGet(TOKEN_KEY);
}

export function getUser() {
  const raw = safeGet(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    safeRemove(USER_KEY); // corrupted value
    return null;
  }
}

export function saveSession({ token, user }) {
  if (token) safeSet(TOKEN_KEY, token);
  if (user) safeSet(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  safeRemove(TOKEN_KEY);
  safeRemove(USER_KEY);
  safeRemove(CART_COUNT_KEY);
  safeRemove(COUPON_KEY);
}

export function isLoggedIn() {
  return Boolean(getToken());
}

function currentPage() {
  return window.location.pathname.split("/").pop() || "index.html";
}

export function loginUrl(returnTo) {
  return returnTo ? `${LOGIN_PAGE}?next=${encodeURIComponent(returnTo)}` : LOGIN_PAGE;
}

/**
 * Send the user to the login page. By default the current page (with its query
 * string) is passed along so login can bring them back.
 */
export function redirectToLogin({ returnTo = true, message } = {}) {
  if (AUTH_PAGES.includes(currentPage())) return; // avoid a redirect loop
  if (message) queueToast(message, "info"); // shown on the login page
  const back = returnTo ? currentPage() + window.location.search : null;
  window.location.replace(loginUrl(back));
}

// Only plain "page.html?query" values are accepted, so `next` can never point
// to another site.
const SAFE_NEXT = /^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/;

// Where to go after login/register: the `next` page if valid, else the menu.
export function getNextPage() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (next && SAFE_NEXT.test(next) && !AUTH_PAGES.includes(next.split("?")[0])) return next;
  return MENU_PAGE;
}

// Call at the top of any page that requires a session.
export function requireAuth() {
  if (!isLoggedIn()) {
    redirectToLogin({ message: "Please log in to continue." });
    return false;
  }
  return true;
}

export function logout() {
  clearSession();
  redirectToLogin({ returnTo: false, message: "You've been logged out." });
}
