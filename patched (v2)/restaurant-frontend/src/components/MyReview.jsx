import { useState } from "react";
import api, { getErrorMessage } from "../api/client";
import { formatDate } from "../utils/format";
import StarPicker from "./StarPicker";

const MAX_COMMENT = 1000;

// The logged-in customer's own review of this item: show it, edit it or delete it.
// onChanged(removed) tells the page to reload the item (new average rating, new list).
export default function MyReview({ review: reviewFromPage, onChanged }) {
  // right after a save, show the answer of the server without waiting for the page to reload
  const [saved, setSaved] = useState(null);
  const review = saved && saved.id === reviewFromPage.id ? saved : reviewFromPage;
  const [mode, setMode] = useState("view"); // "view" | "edit" | "confirm-delete"
  const [rating, setRating] = useState(review.rating);
  const [comment, setComment] = useState(review.comment || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function startEdit() {
    setRating(review.rating);
    setComment(review.comment || "");
    setError("");
    setMessage("");
    setMode("edit");
  }

  function cancel() {
    setError("");
    setMode("view");
  }

  async function save(e) {
    e.preventDefault();
    setError("");
    const newComment = comment.trim() || null;
    if (rating === review.rating && newComment === (review.comment || null)) {
      setMode("view"); // nothing changed, nothing to send
      return;
    }
    setBusy(true);
    try {
      const res = await api.patch(`/reviews/${review.id}`, { rating, comment: newComment });
      setSaved(res.data);
      setMessage("Your review was updated.");
      setMode("view");
      onChanged(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setError("");
    setBusy(true);
    try {
      await api.delete(`/reviews/${review.id}`);
      onChanged(true); // the review is gone, so the page shows the "Leave a review" form again
    } catch (err) {
      if (err.response?.status === 404) {
        onChanged(true); // already deleted somewhere else
        return;
      }
      setError(getErrorMessage(err));
      setMode("view");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "edit") {
    return (
      <form className="form panel" onSubmit={save}>
        <h2>Edit your review</h2>

        <StarPicker value={rating} onChange={setRating} disabled={busy} />

        <label>
          Comment (optional)
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={MAX_COMMENT}
            rows={3}
            disabled={busy}
          />
        </label>

        {error && <p role="alert" className="status status-error">{error}</p>}

        <div className="review-actions">
          <button className="button" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
          <button className="button button-secondary" type="button" onClick={cancel} disabled={busy}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="panel my-review">
      <h2>Your review</h2>
      <p>
        <span className="rating">
          {"★".repeat(review.rating)}
          {"☆".repeat(5 - review.rating)}
        </span>{" "}
        <span className="muted">
          {formatDate(review.updated_at || review.created_at)}
          {review.updated_at ? " (edited)" : ""}
        </span>
      </p>
      {review.comment ? <p>{review.comment}</p> : <p className="muted">No comment.</p>}

      {error && <p role="alert" className="status status-error">{error}</p>}
      {message && <p className="status status-ok">{message}</p>}

      <div className="review-actions">
        {mode === "confirm-delete" ? (
          <>
            <span>Delete your review?</span>
            <button className="button button-danger" type="button" onClick={remove} disabled={busy}>
              {busy ? "Deleting…" : "Yes, delete"}
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => setMode("view")}
              disabled={busy}
            >
              Keep it
            </button>
          </>
        ) : (
          <>
            <button className="button" type="button" onClick={startEdit}>
              Edit review
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setError("");
                setMessage("");
                setMode("confirm-delete");
              }}
            >
              Delete review
            </button>
          </>
        )}
      </div>
    </div>
  );
}
