import { request } from "./api.js";
import { clearSession } from "./auth.js";
import { mountNav } from "./nav.js";
import { clearError, setBusy, showError } from "./ui.js";

const MIN_PASSWORD = 8;
const TOKEN_MESSAGE = "Invalid or expired reset token";

mountNav();

const $ = (id) => document.getElementById(id);
const form = $("reset-form");
const passwordInput = form.elements.password;
const passwordError = $("password-error");
const errorBox = $("form-error");

const token = (new URLSearchParams(window.location.search).get("token") || "").trim();

function setPasswordError(text) {
  passwordError.textContent = text;
  passwordError.hidden = !text;
  if (text) passwordInput.setAttribute("aria-invalid", "true");
  else passwordInput.removeAttribute("aria-invalid");
}

// The link is no use: hide the form and say why, with a way to get a new one.
function showTokenProblem(text = TOKEN_MESSAGE) {
  form.hidden = true;
  clearError(errorBox);
  $("token-problem-text").textContent = text;
  $("token-problem").hidden = false;
  $("page-heading").focus();
}

passwordInput.addEventListener("input", () => setPasswordError(""));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setPasswordError("");
  clearError(errorBox);

  const password = passwordInput.value; // not trimmed: spaces may be part of it
  if (password.length < MIN_PASSWORD) {
    setPasswordError(`Password must be at least ${MIN_PASSWORD} characters.`);
    passwordInput.focus();
    return;
  }

  setBusy(form, true, "Resetting…");
  try {
    await request("POST", "/auth/reset-password", { token, new_password: password }, { redirectOn401: false });
    clearSession(); // a password change ends any old session
    window.location.replace("login.html?reset=1");
  } catch (err) {
    setBusy(form, false);

    if ([400, 404, 410].includes(err.status) && /token/i.test(err.message)) {
      showTokenProblem(err.message);
      return;
    }

    // FastAPI 422: show the message next to the password field.
    const fieldIssue = Array.isArray(err.detail) ? err.detail.find((d) => d.loc?.includes("new_password")) : null;
    if (fieldIssue) {
      setPasswordError(fieldIssue.msg);
      passwordInput.focus();
    } else if (err.status === 400 || err.status === 422) {
      setPasswordError(err.message);
      passwordInput.focus();
    } else {
      showError(errorBox, err.message);
    }
  }
});

if (!token) showTokenProblem();
