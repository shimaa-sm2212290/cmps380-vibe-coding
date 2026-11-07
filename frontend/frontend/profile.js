import { request } from "./api.js";
import { getUser, requireAuth, saveSession } from "./auth.js";
import { mountNav, refreshNav } from "./nav.js";
import { setBusy, setStatus } from "./ui.js";
import { toast } from "./toast.js";

mountNav();

const $ = (id) => document.getElementById(id);
const form = $("profile-form");
const statusEl = $("profile-status");
const formError = $("form-error");
const formSuccess = $("form-success");

const fields = {
  name: { input: form.elements.name, error: $("name-error") },
  email: { input: form.elements.email, error: $("email-error") },
};

let current = null; // the user as the server last returned it

// ---- messages ---------------------------------------------------------------------

function setFieldError(name, message) {
  const { input, error } = fields[name];
  error.textContent = message;
  error.hidden = false;
  input.setAttribute("aria-invalid", "true");
}

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function clearMessages() {
  for (const { input, error } of Object.values(fields)) {
    error.textContent = "";
    error.hidden = true;
    input.removeAttribute("aria-invalid");
  }
  formError.hidden = true;
  formSuccess.hidden = true;
}

// 409 means the email is taken. FastAPI 422s list the field in `loc`; anything else is general.
function showServerError(err) {
  if (err.status === 409) {
    setFieldError("email", err.message);
    fields.email.input.focus();
    return;
  }

  let handled = false;
  if (Array.isArray(err.detail)) {
    for (const d of err.detail) {
      const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
      if (fields[field]) {
        setFieldError(field, d.msg);
        handled = true;
      }
    }
  }
  if (handled) {
    const firstInvalid = form.querySelector('[aria-invalid="true"]');
    firstInvalid?.focus();
  } else {
    showFormError(err.message);
  }
}

// ---- form -----------------------------------------------------------------------------

function fill(user) {
  fields.name.input.value = user.name ?? "";
  fields.email.input.value = user.email ?? "";
}

function validate(values) {
  let ok = true;
  if (!values.name) {
    setFieldError("name", "Enter your name.");
    ok = false;
  }
  if (!/^\S+@\S+\.\S+$/.test(values.email)) {
    setFieldError("email", "Enter a valid email address.");
    ok = false;
  }
  if (!ok) form.querySelector('[aria-invalid="true"]')?.focus();
  return ok;
}

for (const { input, error } of Object.values(fields)) {
  input.addEventListener("input", () => {
    error.hidden = true;
    input.removeAttribute("aria-invalid");
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessages();

  const values = {
    name: fields.name.input.value.trim(),
    email: fields.email.input.value.trim(),
  };
  if (!validate(values)) return;

  // PATCH: send only what changed.
  const changes = {};
  if (values.name !== (current.name ?? "")) changes.name = values.name;
  if (values.email !== (current.email ?? "")) changes.email = values.email;

  if (Object.keys(changes).length === 0) {
    toast("No changes to save.", { type: "info" });
    return;
  }

  setBusy(form, true, "Saving…");
  try {
    const data = await request("PATCH", "/users/me", changes);
    const fromServer = data && typeof data === "object" ? data.user ?? data : {};

    // Keep id/role etc. from before, then what we sent, then what the server says.
    const user = { ...getUser(), ...current, ...changes, ...fromServer };
    delete user.access_token;
    current = user;

    saveSession({ token: data?.access_token, user }); // a fresh token is stored if the server sends one
    refreshNav(); // the navbar shows the new name
    fill(user);

    setBusy(form, false);
    toast("Profile updated.", { type: "success" });
  } catch (err) {
    setBusy(form, false);
    showServerError(err);
  }
});

// ---- start ------------------------------------------------------------------------------

async function init() {
  try {
    const me = await request("GET", "/users/me");
    current = { ...getUser(), ...me };

    // Keep the stored user in step with the server (name, role, ...).
    saveSession({ user: current });
    refreshNav();

    fill(current);
    setStatus(statusEl, "");
    form.hidden = false;
    fields.name.input.focus();
  } catch (err) {
    setStatus(statusEl, err.message);
  }
}

if (requireAuth()) init();
