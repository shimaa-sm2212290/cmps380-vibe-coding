import { API_BASE } from "./api.js";

const PLACEHOLDER_SVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2"></rect>
    <circle cx="9" cy="10" r="1.75"></circle>
    <path d="M21 16l-5-5-8 9"></path>
  </svg>`;

export function placeholderEl() {
  const box = document.createElement("div");
  box.className = "placeholder";
  box.innerHTML = PLACEHOLDER_SVG; // static markup, no user data
  return box;
}

// An <img> for `url`, or a neutral placeholder when it is empty or fails to load.
// `lazy: false` for a picture that is the main content of the page (loads at once).
export function itemImage(url, alt, { lazy = true } = {}) {
  if (!url) return placeholderEl();
  const img = document.createElement("img");
  img.className = "item__image";
  img.src = url.startsWith("/") ? API_BASE + url : url;
  img.alt = alt;
  img.loading = lazy ? "lazy" : "eager";
  img.decoding = "async";
  img.addEventListener("error", () => img.replaceWith(placeholderEl()), { once: true });
  return img;
}
