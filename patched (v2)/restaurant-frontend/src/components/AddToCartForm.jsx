import { useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { CURRENCY } from "../api/config";
import { useAuth } from "../context/useAuth";

const MAX_QUANTITY = 99;
const MAX_NOTES = 500;

export default function AddToCartForm({ item }) {
  const { user } = useAuth();
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (!item.available) return null;

  if (!user) {
    return (
      <p className="muted">
        <Link to="/login">Log in</Link> to add this item to your cart.
      </p>
    );
  }

  function changeQuantity(value) {
    const n = Math.round(Number(value));
    if (Number.isNaN(n)) return;
    setQuantity(Math.min(MAX_QUANTITY, Math.max(1, n)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);
    try {
      await api.post("/cart/items", {
        menu_item_id: item.id,
        quantity,
        customization_notes: notes.trim() || null,
      });
      setMessage(`Added ${quantity} × ${item.name} to your cart.`);
      setQuantity(1);
      setNotes("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form panel" onSubmit={handleSubmit}>
      <h2>Order this item</h2>

      <div className="quantity-row">
        <span>Quantity</span>
        <div className="quantity">
          <button
            type="button"
            className="button button-small"
            onClick={() => changeQuantity(quantity - 1)}
            disabled={quantity <= 1}
            aria-label="Decrease quantity"
          >
            −
          </button>
          <input
            type="number"
            min={1}
            max={MAX_QUANTITY}
            value={quantity}
            onChange={(e) => changeQuantity(e.target.value)}
            aria-label="Quantity"
          />
          <button
            type="button"
            className="button button-small"
            onClick={() => changeQuantity(quantity + 1)}
            disabled={quantity >= MAX_QUANTITY}
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>
      </div>

      <label>
        Notes (optional)
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={MAX_NOTES}
          rows={2}
          placeholder="For example: no onions"
        />
      </label>

      {error && <p role="alert" className="status status-error">{error}</p>}
      {message && (
        <p className="status status-ok">
          {message} <Link to="/cart">View cart</Link>
        </p>
      )}

      <button className="button" type="submit" disabled={submitting}>
        {submitting
          ? "Adding…"
          : `Add to cart · ${CURRENCY}${(item.price * quantity).toFixed(2)}`}
      </button>
    </form>
  );
}
