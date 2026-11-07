import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { money } from "../utils/format";

const MAX_QUANTITY = 99;

export default function CartPage() {
  const navigate = useNavigate();
  const [cart, setCart] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0); // bump to try again
  const [busy, setBusy] = useState(false); // a cart change is in progress
  const [actionError, setActionError] = useState("");

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(""); // the coupon the shown totals use
  const [couponError, setCouponError] = useState("");

  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState("");

  // Load the cart. With a coupon code the server also calculates the discount.
  const loadCart = useCallback(async (code) => {
    try {
      const res = await api.get("/cart", { params: { coupon_code: code || undefined } });
      setCart(res.data);
      setAppliedCoupon(res.data.coupon_code || "");
      setCouponError("");
    } catch (err) {
      if (code && err.response?.status === 400) {
        // the coupon is not valid (any more): show the cart without it
        setCouponError(getErrorMessage(err));
        const res = await api.get("/cart");
        setCart(res.data);
        setAppliedCoupon("");
      } else {
        throw err;
      }
    }
  }, []);

  // First load of the cart (no coupon yet)
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/cart", { signal: controller.signal })
      .then((res) => setCart(res.data))
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  async function change(request) {
    setBusy(true);
    setActionError("");
    setOrderError("");
    try {
      await request();
      await loadCart(appliedCoupon);
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function setQuantity(line, quantity) {
    const q = Math.min(MAX_QUANTITY, Math.max(1, quantity));
    if (q === line.quantity) return;
    change(() => api.patch(`/cart/items/${line.id}`, { quantity: q }));
  }

  function removeLine(line) {
    change(() => api.delete(`/cart/items/${line.id}`));
  }

  function clearCart() {
    change(() => api.delete("/cart"));
  }

  async function applyCoupon(e) {
    e.preventDefault();
    const code = couponInput.trim();
    if (!code) return;
    setBusy(true);
    setActionError("");
    try {
      await loadCart(code);
    } catch (err) {
      setCouponError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function changeCouponInput(value) {
    setCouponInput(value);
    setOrderError("");
    // the discount shown belongs to the old code: show the plain total again
    if (appliedCoupon && value.trim().toUpperCase() !== appliedCoupon.toUpperCase()) {
      setBusy(true);
      loadCart("")
        .catch((err) => setActionError(getErrorMessage(err)))
        .finally(() => setBusy(false));
    }
  }

  async function placeOrder() {
    setOrderError("");
    setPlacing(true);
    try {
      const code = couponInput.trim();
      const res = await api.post("/orders", code ? { coupon_code: code } : {});
      // success: empty the cart view and show the new order
      setCart({ items: [], item_count: 0, subtotal: 0, coupon_code: null, discount_amount: 0, total: 0 });
      setCouponInput("");
      setAppliedCoupon("");
      navigate(`/orders/${res.data.id}`, { state: { justPlaced: true } });
    } catch (err) {
      setOrderError(getErrorMessage(err));
      setPlacing(false);
    }
  }

  if (loadError) {
    return (
      <section>
        <h1>Your cart</h1>
        <ErrorMessage
          message={loadError}
          onRetry={() => {
            setLoadError("");
            setReload((n) => n + 1);
          }}
        />
      </section>
    );
  }
  if (!cart) {
    return (
      <section>
        <h1>Your cart</h1>
        <Spinner label="Loading your cart…" />
      </section>
    );
  }
  if (cart.items.length === 0) {
    return (
      <section>
        <h1>Your cart</h1>
        <p className="muted">Your cart is empty.</p>
        <Link className="button" to="/menu">
          Browse the menu
        </Link>
      </section>
    );
  }

  const hasUnavailable = cart.items.some((line) => !line.menu_item.available);

  return (
    <section>
      <h1>Your cart</h1>

      <ul className="cart-lines">
        {cart.items.map((line) => (
          <li key={line.id} className="cart-line">
            {line.menu_item.image_url ? (
              <img className="cart-thumb" src={line.menu_item.image_url} alt="" />
            ) : (
              <div className="cart-thumb card-image-empty" />
            )}

            <div className="cart-line-info">
              <Link to={`/menu/${line.menu_item.id}`}>
                <strong>{line.menu_item.name}</strong>
              </Link>
              <span className="muted">{money(line.unit_price)} each</span>
              {line.customization_notes && (
                <span className="muted">Notes: {line.customization_notes}</span>
              )}
              {!line.menu_item.available && (
                <span className="unavailable">No longer available: remove it to order</span>
              )}
            </div>

            <div className="quantity">
              <button
                type="button"
                className="button button-small"
                onClick={() => setQuantity(line, line.quantity - 1)}
                disabled={busy || placing || line.quantity <= 1}
                aria-label={`Decrease quantity of ${line.menu_item.name}`}
              >
                −
              </button>
              <span className="quantity-value">{line.quantity}</span>
              <button
                type="button"
                className="button button-small"
                onClick={() => setQuantity(line, line.quantity + 1)}
                disabled={busy || placing || line.quantity >= MAX_QUANTITY}
                aria-label={`Increase quantity of ${line.menu_item.name}`}
              >
                +
              </button>
            </div>

            <strong className="cart-line-total">{money(line.line_total)}</strong>

            <button
              type="button"
              className="link-button"
              onClick={() => removeLine(line)}
              disabled={busy || placing}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      {actionError && <p role="alert" className="status status-error">✗ {actionError}</p>}

      <form className="coupon-row" onSubmit={applyCoupon}>
        <input
          type="text"
          placeholder="Coupon code (optional)"
          value={couponInput}
          onChange={(e) => changeCouponInput(e.target.value)}
          maxLength={50}
          aria-label="Coupon code"
        />
        <button className="button" type="submit" disabled={busy || placing || !couponInput.trim()}>
          Apply
        </button>
      </form>
      {couponError && <p role="alert" className="status status-error">✗ {couponError}</p>}
      {appliedCoupon && !couponError && (
        <p className="status status-ok">✓ Coupon {appliedCoupon} applied</p>
      )}

      <dl className="totals panel">
        <div>
          <dt>Subtotal</dt>
          <dd>{money(cart.subtotal)}</dd>
        </div>
        {cart.coupon_code && (
          <div>
            <dt>Discount ({cart.coupon_code})</dt>
            <dd>−{money(cart.discount_amount)}</dd>
          </div>
        )}
        <div className="totals-final">
          <dt>Total</dt>
          <dd>{money(cart.total)}</dd>
        </div>
      </dl>

      {orderError && <p role="alert" className="status status-error">✗ {orderError}</p>}

      <div className="cart-actions">
        <button
          type="button"
          className="button"
          onClick={placeOrder}
          disabled={placing || busy || hasUnavailable}
        >
          {placing ? "Placing order…" : "Place order"}
        </button>
        <button
          type="button"
          className="link-button"
          onClick={clearCart}
          disabled={placing || busy}
        >
          Empty cart
        </button>
      </div>
    </section>
  );
}
