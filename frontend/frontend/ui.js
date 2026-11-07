// Small form helpers shared by the login and register pages.

export function showError(el, message) {
  el.textContent = message;
  el.hidden = false;
}

export function clearError(el) {
  el.textContent = "";
  el.hidden = true;
}

export function setBusy(form, busy, busyLabel) {
  const button = form.querySelector('button[type="submit"]');
  form.setAttribute("aria-busy", String(busy));
  for (const field of form.elements) field.disabled = busy;
  if (!button) return;
  if (busy) {
    button.dataset.label = button.textContent;
    button.textContent = busyLabel;
  } else if (button.dataset.label) {
    button.textContent = button.dataset.label;
  }
}

// A status line. Text that ends with "…" is shown with a spinner (see .is-loading in the CSS),
// so every "Loading…" message looks the same.
export function setStatus(el, text) {
  const value = text ?? "";
  el.textContent = value;
  el.classList.toggle("is-loading", /…$/.test(value));
}
