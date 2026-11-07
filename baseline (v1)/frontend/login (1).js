import { request } from "./api.js";
import { saveSession, isLoggedIn, getNextPage } from "./auth.js";
import { mountNav } from "./nav.js";
import { showError, clearError, setBusy } from "./ui.js";

mountNav();

if (isLoggedIn()) window.location.replace(getNextPage());

const form = document.getElementById("login-form");
const errorBox = document.getElementById("form-error");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError(errorBox);

  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;

  if (!email || !password) {
    showError(errorBox, "Enter your email and password.");
    return;
  }

  setBusy(form, true, "Logging in…");
  try {
    // 401 here means wrong credentials, so don't treat it as an expired session.
    const data = await request("POST", "/auth/login", { email, password }, { redirectOn401: false });
    if (!data?.access_token) throw new Error("The server did not return a token.");
    saveSession({ token: data.access_token, user: data.user });
    window.location.replace(getNextPage());
  } catch (err) {
    setBusy(form, false);
    showError(errorBox, err.message);
    form.elements.password.focus();
  }
});

// Keep the return-to page when switching to the register form.
const registerLink = document.querySelector('a[href="register.html"]');
const nextParam = new URLSearchParams(window.location.search).get("next");
if (registerLink && nextParam) registerLink.search = `?next=${encodeURIComponent(nextParam)}`;

// Arriving from a successful password reset.
if (new URLSearchParams(window.location.search).get("reset")) {
  document.getElementById("reset-notice").hidden = false;
}
