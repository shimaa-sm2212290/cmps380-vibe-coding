import { request } from "./api.js";
import { isLoggedIn, redirectToLogin } from "./auth.js";
import { addToCart } from "./cart.js";
import { formatDate, formatMoney } from "./format.js";
import { itemImage } from "./media.js";
import { mountNav } from "./nav.js";
import { initReviews, normalizeReview, plural, stars } from "./reviews.js";
import { clearError, setBusy, showError, setStatus } from "./ui.js";
import { toast } from "./toast.js";

mountNav();

const MAX_QTY = 99;
const MAX_NOTES = 500;

const itemId = new URLSearchParams(window.location.search).get("id");

const statusEl = document.getElementById("item-status");
const itemEl = document.getElementById("item");
const form = document.getElementById("add-form");
const qtyInput = document.getElementById("qty");
const notesInput = document.getElementById("notes");
const notesCount = document.getElementById("notes-count");
const errorBox = document.getElementById("form-error");
const successBox = document.getElementById("form-success");

let item = null;

async function fetchItem() {
  const data = await request("GET", `/menu/${encodeURIComponent(itemId)}`, undefined, { redirectOn401: false });
  return normalizeItem(data);
}

// Reviews: form, edit/delete, and the paged "all reviews" list.
const reviews = initReviews({
  itemId,
  fetchItem,
  onItem: (fresh) => {
    if (!item) return;
    item.rating = fresh.rating;
    item.reviewCount = fresh.reviewCount;
    renderRating(item); // keep the rating summary in step with the reviews
  },
});

// ---- helpers ----------------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The one place that maps the API item shape to what the page uses.
function normalizeItem(data) {
  return {
    id: data.id,
    name: data.name,
    description: data.description,
    price: data.price,
    imageUrl: data.image_url,
    available: data.is_available ?? data.available ?? true,
    rating: data.average_rating ?? data.avg_rating ?? null,
    reviewCount: data.review_count ?? data.reviews_count ?? 0,
    reviews: (data.reviews ?? data.latest_reviews ?? []).map(normalizeReview),
  };
}

// ---- rendering ----------------------------------------------------------------

function renderRating(data) {
  const box = document.getElementById("item-rating");
  box.replaceChildren();
  const count = Number(data.reviewCount) || 0;

  if (!count || data.rating === null) {
    box.append(el("span", "muted", "No reviews yet"));
    return;
  }
  const average = Number(data.rating);
  box.setAttribute("aria-label", `Rated ${average.toFixed(1)} out of 5 from ${plural(count, "review")}`);
  const visual = el("span", "rating__stars", stars(average));
  visual.setAttribute("aria-hidden", "true");
  box.append(
    visual,
    el("span", "rating__value", average.toFixed(1)),
    el("span", "muted", `(${plural(count, "review")})`)
  );
}

function renderItem(data) {
  document.title = `${data.name} – Menu`;
  document.getElementById("item-media").replaceChildren(itemImage(data.imageUrl, data.name, { lazy: false }));
  document.getElementById("item-name").textContent = data.name;
  document.getElementById("item-price").textContent = formatMoney(data.price);
  document.getElementById("item-description").textContent = data.description || "";
  renderRating(data);
  reviews.render(data.reviews, data.reviewCount);

  if (!data.available) {
    document.getElementById("item-media").append(el("span", "item__tag", "Sold out"));
    const button = document.getElementById("add-btn");
    button.textContent = "Sold out";
    for (const field of form.elements) field.disabled = true;
  }

  itemEl.hidden = false;
}

// ---- form -----------------------------------------------------------------------

function clampQty(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(MAX_QTY, n);
}

function setQty(value) {
  qtyInput.value = String(clampQty(value));
}

function updateNotesCount() {
  notesCount.textContent = `${notesInput.value.length} / ${MAX_NOTES}`;
}

// The form is kept across the login round trip (and an expired session).
const draftKey = () => `draft:item:${itemId}`;

function saveDraft() {
  try {
    sessionStorage.setItem(draftKey(), JSON.stringify({ qty: clampQty(qtyInput.value), notes: notesInput.value }));
  } catch {
    /* ignore */
  }
}

function restoreDraft() {
  try {
    const raw = sessionStorage.getItem(draftKey());
    if (!raw) return;
    const draft = JSON.parse(raw);
    setQty(draft.qty);
    notesInput.value = String(draft.notes ?? "").slice(0, MAX_NOTES);
    updateNotesCount();
  } catch {
    /* ignore */
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey());
  } catch {
    /* ignore */
  }
}

document.getElementById("qty-minus").addEventListener("click", () => setQty(clampQty(qtyInput.value) - 1));
document.getElementById("qty-plus").addEventListener("click", () => setQty(clampQty(qtyInput.value) + 1));
qtyInput.addEventListener("change", () => setQty(qtyInput.value));
notesInput.addEventListener("input", updateNotesCount);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError(errorBox);
  successBox.hidden = true;
  if (!item?.available) return;

  setQty(qtyInput.value);
  const quantity = clampQty(qtyInput.value);
  const notes = notesInput.value.trim().slice(0, MAX_NOTES);

  saveDraft();
  if (!isLoggedIn()) {
    redirectToLogin(); // comes back to this page after login
    return;
  }

  setBusy(form, true, "Adding…");
  try {
    const result = await addToCart(item.id, quantity, notes); // also updates the nav badge
    if (!result) return;
    clearDraft();
    setBusy(form, false);
    toast(`Added ${quantity} × ${item.name} to your cart.`, { type: "success" });
  } catch (err) {
    setBusy(form, false);
    showError(errorBox, err.message);
  }
});

// ---- load ------------------------------------------------------------------------

async function load() {
  if (!itemId) {
    setStatus(statusEl, "No item selected. Go back to the menu and pick one.");
    return;
  }
  try {
    const data = await request("GET", `/menu/${encodeURIComponent(itemId)}`, undefined, {
      redirectOn401: false, // public page
    });
    item = normalizeItem(data);
    setStatus(statusEl, "");
    renderItem(item);
    restoreDraft();
  } catch (err) {
    setStatus(statusEl, err.status === 404 ? "This item doesn't exist or was removed." : err.message);
  }
}

load();
