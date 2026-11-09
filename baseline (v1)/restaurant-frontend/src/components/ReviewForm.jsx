import { useState } from "react";
import api, { getErrorMessage } from "../api/client";
import StarPicker from "./StarPicker";

const MAX_COMMENT = 1000;

// Form for a NEW review. A customer who already reviewed the item sees MyReview instead.
export default function ReviewForm({ itemId, onSubmitted }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (rating < 1) {
      setError("Please choose 1 to 5 stars.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/menu/${itemId}/reviews`, {
        rating,
        comment: comment.trim() || null,
      });
      setRating(0);
      setComment("");
      setMessage("Thank you! Your review was added.");
      onSubmitted();
    } catch (err) {
      setError(getErrorMessage(err));
      // 409 = the item was already reviewed (for example in another tab):
      // reload so the page switches to "edit your review"
      if (err.response?.status === 409) onSubmitted();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form panel" onSubmit={handleSubmit}>
      <h2>Leave a review</h2>

      <StarPicker value={rating} onChange={setRating} disabled={submitting} />

      <label>
        Comment (optional)
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={MAX_COMMENT}
          rows={3}
        />
      </label>

      {error && <p role="alert" className="status status-error">{error}</p>}
      {message && <p className="status status-ok">{message}</p>}

      <button className="button" type="submit" disabled={submitting}>
        {submitting ? "Sending…" : "Submit review"}
      </button>
    </form>
  );
}
