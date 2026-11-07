import { request } from "./api.js";
import { getUser, isLoggedIn, loginUrl } from "./auth.js";
import { formatDate } from "./format.js";

const NEWEST_LIMIT = 10;
const PAGE_SIZE = 10;
const MAX_COMMENT = 1000;

let uid = 0;

// ---- shared helpers (also used by item.js) -------------------------------------

export function stars(value) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));
  return "★".repeat(filled) + "☆".repeat(5 - filled);
}

export function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// The one place that maps the API review shape to what the page uses.
export function normalizeReview(r) {
  return {
    id: r.id,
    authorId: r.user_id ?? r.author_id ?? r.user?.id ?? null,
    mineFlag: r.is_mine ?? r.is_own ?? null, // used when the server says it
    name: r.reviewer_name ?? r.reviewer ?? r.user_name ?? "Customer", // already shortened by the API
    rating: Number(r.rating) || 0,
    comment: r.comment ?? r.text ?? "",
    date: r.created_at ?? r.date ?? null,
  };
}

function isMine(review) {
  if (!isLoggedIn()) return false;
  if (review.mineFlag !== null && review.mineFlag !== undefined) return Boolean(review.mineFlag);
  const user = getUser();
  return review.authorId !== null && user?.id !== undefined && String(review.authorId) === String(user.id);
}

function isAdmin() {
  return isLoggedIn() && String(getUser()?.role ?? "").toLowerCase() === "admin";
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const MESSAGES = {
  create: {
    403: "You can review this dish after you've received it in a completed order.",
    409: "You've already reviewed this dish. You can edit your review instead.",
  },
  change: {
    403: "You can only change your own review.",
    404: "This review no longer exists.",
  },
};

function friendly(err, kind) {
  return MESSAGES[kind]?.[err.status] ?? err.message;
}

// ---- the star + comment form (create and edit) ---------------------------------------

function buildForm({ rating = 0, comment = "", submitLabel, busyLabel, errorKind, onSubmit, onCancel }) {
  const id = ++uid;
  const form = el("form", "review-form");
  form.noValidate = true;

  const fieldset = el("fieldset");
  fieldset.append(el("legend", "field__label", "Your rating"));
  const starBox = el("div", "stars");
  for (let value = 5; value >= 1; value--) {
    const input = el("input", "sr-only");
    input.type = "radio";
    input.name = `rating-${id}`;
    input.id = `rating-${id}-${value}`;
    input.value = String(value);
    input.checked = value === rating;

    const label = el("label");
    label.htmlFor = input.id;
    const glyph = el("span", "", "★");
    glyph.setAttribute("aria-hidden", "true");
    label.append(el("span", "sr-only", plural(value, "star")), glyph);
    starBox.append(input, label); // DOM order 5..1, shown 1..5 with row-reverse
  }
  fieldset.append(starBox);

  const field = el("div", "field");
  const commentLabel = el("label", "field__label", "Comment (optional)");
  commentLabel.htmlFor = `comment-${id}`;
  const textarea = el("textarea");
  textarea.id = `comment-${id}`;
  textarea.rows = 3;
  textarea.maxLength = MAX_COMMENT;
  textarea.value = comment;
  field.append(commentLabel, textarea);

  const error = el("p", "form__error");
  error.setAttribute("role", "alert");
  error.hidden = true;

  const buttons = el("div", "review-form__buttons");
  const submit = el("button", "btn", submitLabel);
  submit.type = "submit";
  buttons.append(submit);
  if (onCancel) {
    const cancel = el("button", "btn btn--quiet", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", onCancel);
    buttons.append(cancel);
  }

  form.append(fieldset, field, error, buttons);

  const showMessage = (text) => {
    error.textContent = text;
    error.hidden = false;
  };

  const setBusy = (busy) => {
    for (const control of form.elements) control.disabled = busy;
    submit.textContent = busy ? busyLabel : submitLabel;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;

    const checked = form.querySelector('input[type="radio"]:checked');
    if (!checked) {
      showMessage("Choose a star rating from 1 to 5.");
      return;
    }

    setBusy(true);
    try {
      await onSubmit({ rating: Number(checked.value), comment: textarea.value.trim() });
    } catch (err) {
      if (form.isConnected) {
        setBusy(false);
        showMessage(friendly(err, errorKind));
      }
    }
  });

  return form;
}

// ---- the reviews section ----------------------------------------------------------

/**
 * @param {object} opts
 * @param {string} opts.itemId
 * @param {() => Promise<object>} opts.fetchItem   returns the normalized item (with .reviews)
 * @param {(item: object) => void} opts.onItem     called with a fresh item so the rating summary can update
 */
export function initReviews({ itemId, fetchItem, onItem }) {
  const $ = (id) => document.getElementById(id);
  const section = $("reviews-section");
  const title = $("reviews-title");
  const formArea = $("review-form-area");
  const list = $("reviews");
  const emptyEl = $("reviews-empty");
  const allList = $("all-reviews");
  const errorEl = $("reviews-error");
  const showAllBtn = $("show-all");
  const moreBtn = $("all-more");

  const state = {
    reviews: [], // newest, from the item response
    total: 0,
    allOpen: false,
    flash: "",
    all: { offset: 0, loading: false, hasMore: false, run: 0 },
  };

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  // -- one review ------------------------------------------------------------

  function renderReview(review) {
    const li = el("li", "review");

    const view = () => {
      li.replaceChildren();
      const mine = isMine(review);

      const head = el("div", "review__head");
      head.append(el("span", "review__name", review.name));
      if (mine) head.append(el("span", "review__you", "Your review"));
      const rating = el("span", "rating__stars", stars(review.rating));
      rating.setAttribute("role", "img");
      rating.setAttribute("aria-label", `Rated ${review.rating} out of 5`);
      head.append(rating);
      if (review.date) head.append(el("time", "muted", formatDate(review.date)));
      li.append(head);

      if (review.comment) li.append(el("p", "review__comment", review.comment));

      const canDelete = mine || isAdmin();
      if (!mine && !canDelete) return;

      const error = el("p", "form__error review__error");
      error.setAttribute("role", "alert");
      error.hidden = true;

      const actions = el("div", "review__actions");

      if (mine) {
        const edit = el("button", "link-btn", "Edit");
        edit.type = "button";
        edit.addEventListener("click", () => {
          li.replaceChildren(
            buildForm({
              rating: review.rating,
              comment: review.comment,
              submitLabel: "Save changes",
              busyLabel: "Saving…",
              errorKind: "change",
              onSubmit: async ({ rating, comment }) => {
                await request("PATCH", `/reviews/${encodeURIComponent(review.id)}`, {
                  rating,
                  comment: comment || null,
                });
                await refresh();
              },
              onCancel: view,
            })
          );
          (li.querySelector('input[type="radio"]:checked') ?? li.querySelector('input[type="radio"]'))?.focus();
        });
        actions.append(edit);
      }

      if (canDelete) {
        const del = el("button", "link-btn", "Delete");
        del.type = "button";
        del.addEventListener("click", async () => {
          if (!window.confirm(mine ? "Delete your review?" : "Delete this review?")) return;
          del.disabled = true;
          error.hidden = true;
          try {
            await request("DELETE", `/reviews/${encodeURIComponent(review.id)}`);
            await refresh();
          } catch (err) {
            del.disabled = false;
            error.textContent = friendly(err, "change");
            error.hidden = false;
            if (err.status === 404) await refresh();
          }
        });
        actions.append(del);
      }

      li.append(actions, error);
    };

    view();
    return li;
  }

  // -- the form area (write a review / log in / already reviewed) ----------------

  function renderFormArea() {
    formArea.replaceChildren();

    if (!isLoggedIn()) {
      const p = el("p", "muted");
      const link = el("a", "", "Log in to write a review");
      link.href = loginUrl(`item.html${window.location.search}`);
      p.append(link, ".");
      formArea.append(p);
      return;
    }

    if (state.flash) {
      const ok = el("p", "form__success", state.flash);
      ok.setAttribute("role", "status");
      formArea.append(ok);
      state.flash = "";
    }

    if (state.reviews.some(isMine)) {
      formArea.append(el("p", "muted", "You've reviewed this dish. You can edit or delete your review below."));
      return;
    }

    formArea.append(
      el("h3", "review-form__title", "Write a review"),
      buildForm({
        submitLabel: "Post review",
        busyLabel: "Posting…",
        errorKind: "create",
        onSubmit: async ({ rating, comment }) => {
          await request("POST", `/menu/${encodeURIComponent(itemId)}/reviews`, {
            rating,
            comment: comment || undefined,
          });
          state.flash = "Thanks! Your review was posted.";
          await refresh();
        },
      })
    );
  }

  // -- newest list / all list -----------------------------------------------------

  function applyMode() {
    title.textContent = state.allOpen ? "All reviews" : "Newest reviews";
    list.hidden = state.allOpen;
    allList.hidden = !state.allOpen;
    emptyEl.hidden = state.allOpen || state.reviews.length > 0;
    showAllBtn.setAttribute("aria-expanded", String(state.allOpen));
    showAllBtn.textContent = state.allOpen ? "Show newest only" : "Show all reviews";
    showAllBtn.hidden = !(state.allOpen || state.total > Math.min(state.reviews.length, NEWEST_LIMIT));
    moreBtn.hidden = !(state.allOpen && state.all.hasMore);
  }

  function render(reviews, total) {
    const newest = [...reviews]
      .sort((a, b) => (b.date ? Date.parse(b.date) || 0 : 0) - (a.date ? Date.parse(a.date) || 0 : 0))
      .slice(0, NEWEST_LIMIT);

    state.reviews = newest;
    state.total = Number(total) || reviews.length;
    list.replaceChildren(...newest.map(renderReview));
    section.hidden = false;
    renderFormArea();
    applyMode();
  }

  async function loadAll(reset) {
    const a = state.all;
    if (reset) {
      a.offset = 0;
      a.hasMore = false;
      allList.replaceChildren();
    } else if (a.loading) {
      return;
    }

    const run = ++a.run;
    a.loading = true;
    moreBtn.disabled = true;
    errorEl.hidden = true;

    try {
      const data = await request("GET", `/menu/${encodeURIComponent(itemId)}/reviews`, undefined, {
        query: { limit: PAGE_SIZE, offset: a.offset },
        redirectOn401: false, // public list
      });
      if (run !== a.run) return;

      const raw = Array.isArray(data) ? data : data?.items ?? [];
      const total = Array.isArray(data) ? null : data?.total ?? null;
      const items = raw.map(normalizeReview);
      allList.append(...items.map(renderReview));
      a.offset += items.length;
      a.hasMore = total !== null ? a.offset < total : items.length === PAGE_SIZE;
    } catch (err) {
      if (run === a.run) showError(err.message);
    } finally {
      if (run === a.run) {
        a.loading = false;
        moreBtn.disabled = false;
        applyMode();
      }
    }
  }

  // Reload after a change so the summary, the lists and the form agree with the server.
  async function refresh() {
    errorEl.hidden = true;
    try {
      const fresh = await fetchItem();
      onItem(fresh);
      render(fresh.reviews, fresh.reviewCount);
      if (state.allOpen) await loadAll(true);
    } catch (err) {
      showError(err.message);
    }
  }

  showAllBtn.addEventListener("click", async () => {
    state.allOpen = !state.allOpen;
    applyMode();
    if (state.allOpen) await loadAll(true);
  });

  moreBtn.addEventListener("click", () => loadAll(false));

  return { render };
}
