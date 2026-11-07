// Toast messages: toast("Saved.", { type: "success" }).
// queueToast() keeps a message across a page change (for example a redirect).

const QUEUE_KEY = "flash_toasts";
const MAX_VISIBLE = 4;
const DURATION_MS = { success: 4000, info: 5000, error: 8000 };

let container = null;

function getContainer() {
  if (!container || !container.isConnected) {
    container = document.createElement("div");
    container.className = "toasts";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "false");
    document.body.append(container);
  }
  return container;
}

/**
 * @param {string} message
 * @param {{ type?: "success" | "error" | "info", duration?: number }} [options]
 * @returns {() => void} a function that dismisses the toast
 */
export function toast(message, { type = "info", duration } = {}) {
  if (!message) return () => {};

  const box = document.createElement("div");
  box.className = `toast toast--${type}`;
  box.setAttribute("role", type === "error" ? "alert" : "status");

  const text = document.createElement("span");
  text.className = "toast__text";
  text.textContent = message;

  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast__close";
  close.setAttribute("aria-label", "Dismiss message");
  close.textContent = "×";

  box.append(text, close);

  const list = getContainer();
  while (list.children.length >= MAX_VISIBLE) list.firstElementChild.remove();
  list.append(box);

  // Closes after a while; stays open while the pointer or keyboard focus is on it.
  let timer = null;
  const dismiss = () => {
    clearTimeout(timer);
    box.remove();
  };
  const start = () => {
    clearTimeout(timer);
    timer = setTimeout(dismiss, duration ?? DURATION_MS[type] ?? DURATION_MS.info);
  };
  const pause = () => clearTimeout(timer);

  close.addEventListener("click", dismiss);
  box.addEventListener("mouseenter", pause);
  box.addEventListener("mouseleave", start);
  box.addEventListener("focusin", pause);
  box.addEventListener("focusout", start);
  start();

  return dismiss;
}

export function queueToast(message, type = "info") {
  try {
    const list = JSON.parse(sessionStorage.getItem(QUEUE_KEY) || "[]");
    list.push({ message, type });
    sessionStorage.setItem(QUEUE_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: the message is simply not shown */
  }
}

function showQueued() {
  try {
    const raw = sessionStorage.getItem(QUEUE_KEY);
    if (!raw) return;
    sessionStorage.removeItem(QUEUE_KEY);
    for (const item of JSON.parse(raw)) toast(item.message, { type: item.type });
  } catch {
    /* ignore */
  }
}

// Messages queued before a redirect appear on the next page.
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showQueued);
else showQueued();
