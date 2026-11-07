import { request } from "./api.js";
import { mountNav } from "./nav.js";
import { clearError, setBusy, showError } from "./ui.js";

// The same text is shown whether or not the email belongs to an account.
const NEUTRAL_MESSAGE = "If an account exists for that email, a password reset link has been sent.";

mountNav();

const form = document.getElementById("forgot-form");
const emailInput = form.elements.email;
const emailError = document.getElementById("email-error");
const message = document.getElementById("form-message");
const errorBox = document.getElementById("form-error");

function setEmailError(text) {
  emailError.textContent = text;
  emailError.hidden = !text;
  if (text) emailInput.setAttribute("aria-invalid", "true");
  else emailInput.removeAttribute("aria-invalid");
}

emailInput.addEventListener("input", () => setEmailError(""));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setEmailError("");
  clearError(errorBox);
  message.hidden = true;

  const email = emailInput.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    setEmailError("Enter a valid email address.");
    emailInput.focus();
    return;
  }

  setBusy(form, true, "Sending…");
  try {
    await request("POST", "/auth/forgot-password", { email }, { redirectOn401: false });
    message.textContent = NEUTRAL_MESSAGE;
    message.hidden = false;
  } catch (err) {
    // Nothing was sent when the server was unreachable, rate-limited or failing,
    // so say so. Any other answer gets the same neutral text, so the page never
    // reveals whether an email is registered.
    if (err.status === 0 || err.status === 429) {
      showError(errorBox, err.message);
    } else if (err.status >= 500) {
      showError(errorBox, "Something went wrong on our side. Please try again in a moment.");
    } else {
      message.textContent = NEUTRAL_MESSAGE;
      message.hidden = false;
    }
  } finally {
    setBusy(form, false);
  }
});
