import { useState } from "react";
import api, { getErrorMessage } from "../api/client";

const MAX_COMMENT = 1000;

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
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form panel" onSubmit={handleSubmit}>
      <h2>Leave a review</h2>

      <div className="star-picker" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={n <= rating ? "star star-on" : "star"}
            onClick={() => setRating(n)}
          >
            ★
          </button>
        ))}
      </div>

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
