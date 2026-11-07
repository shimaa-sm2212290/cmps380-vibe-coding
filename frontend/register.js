import { request } from "./api.js";
import { saveSession, isLoggedIn, getNextPage } from "./auth.js";
import { mountNav } from "./nav.js";
import { showError, clearError, setBusy } from "./ui.js";

const MIN_PASSWORD = 8;

mountNav();

if (isLoggedIn()) window.location.replace(getNextPage());

const form = document.getElementById("register-form");
const errorBox = document.getElementById("form-error");

function validate({ name, email, password }) {
  if (!name) return { message: "Enter your name.", field: "name" };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { message: "Enter a valid email address.", field: "email" };
  if (password.length < MIN_PASSWORD) {
    return { message: `Password must be at least ${MIN_PASSWORD} characters.`, field: "password" };
  }
  return null;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError(errorBox);

  const values = {
    name: form.elements.name.value.trim(),
    email: form.elements.email.value.trim(),
    password: form.elements.password.value,
  };

  const problem = validate(values);
  if (problem) {
    showError(errorBox, problem.message);
    form.elements[problem.field].focus();
    return;
  }

  setBusy(form, true, "Creating account…");
  try {
    const data = await request("POST", "/auth/register", values, { redirectOn401: false });
    if (!data?.access_token) throw new Error("The server did not return a token.");
    saveSession({ token: data.access_token, user: data.user });
    window.location.replace(getNextPage());
  } catch (err) {
    setBusy(form, false);
    showError(errorBox, err.message);
    // 409: the email is taken, so put the cursor where the fix goes.
    (err.status === 409 ? form.elements.email : form.elements.password).focus();
  }
});

// Keep the return-to page when switching to the login form.
const loginLink = document.querySelector('a[href="login.html"]:not(.nav__link):not(.nav__brand)');
if (loginLink) loginLink.search = window.location.search;
