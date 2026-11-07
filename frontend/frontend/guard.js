import { getUser, isLoggedIn, MENU_PAGE, redirectToLogin } from "./auth.js";
import { queueToast } from "./toast.js";

export function currentRole() {
  if (!isLoggedIn()) return null;
  return String(getUser()?.role || "customer").toLowerCase();
}

/**
 * Route guard for a page that only some roles may open.
 * Guests are sent to the login page (and come back afterwards); a signed-in user
 * with the wrong role is sent to the menu with a message.
 * Returns true when the page may be shown. (The server still enforces access.)
 *
 *   if (requireRole(["staff", "admin"])) { ...start the page... }
 */
export function requireRole(allowed) {
  if (!isLoggedIn()) {
    redirectToLogin({ message: "Please log in to continue." });
    return false;
  }
  if (!allowed.includes(currentRole())) {
    queueToast("You don't have access to that page.", "error");
    window.location.replace(MENU_PAGE);
    return false;
  }
  return true;
}
