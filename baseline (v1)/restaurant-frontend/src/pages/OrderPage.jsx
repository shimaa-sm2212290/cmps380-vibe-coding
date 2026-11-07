import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { formatDateTime, money } from "../utils/format";

export default function OrderPage() {
  const { id } = useParams();
  const location = useLocation();
  const justPlaced = Boolean(location.state?.justPlaced);
  // The result is stored with the id it belongs to, so an old order is never shown for a new address.
  const [result, setResult] = useState({ id: null, order: null, error: "", notFound: false });

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(`/orders/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((res) => setResult({ id, order: res.data, error: "", notFound: false }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        const status = err.response?.status;
        const notFound = status === 404 || status === 422;
        setResult({ id, order: null, error: notFound ? "" : getErrorMessage(err), notFound });
      });
    return () => controller.abort();
  }, [id]);

  const loading = result.id !== id;
  const { order, error, notFound } = result;

  return (
    <section>
      {loading && <p className="muted">Loading the order…</p>}
      {!loading && error && <p className="status status-error">✗ {error}</p>}
      {!loading && notFound && <p className="muted">This order does not exist.</p>}

      {!loading && order && (
        <>
          {justPlaced && (
            <p className="status status-ok">✓ Thank you! Your order has been placed.</p>
          )}

          <h1>Order #{order.id}</h1>
          <p>
            <span className={`badge status-${order.status}`}>{order.status}</span>{" "}
            <span className="muted">Placed {formatDateTime(order.created_at)}</span>
          </p>

          <ul className="cart-lines">
            {order.items.map((line) => (
              <li key={line.id} className="order-line">
                <div className="cart-line-info">
                  <strong>
                    {line.quantity} × {line.item_name}
                  </strong>
                  {line.customization_notes && (
                    <span className="muted">Notes: {line.customization_notes}</span>
                  )}
                </div>
                <strong>{money(line.line_total)}</strong>
              </li>
            ))}
          </ul>

          <dl className="totals panel">
            <div>
              <dt>Subtotal</dt>
              <dd>{money(order.subtotal)}</dd>
            </div>
            {order.coupon_code && (
              <div>
                <dt>Discount ({order.coupon_code})</dt>
                <dd>−{money(order.discount_amount)}</dd>
              </div>
            )}
            <div className="totals-final">
              <dt>Total</dt>
              <dd>{money(order.total_price)}</dd>
            </div>
          </dl>
        </>
      )}

      <p>
        <Link to="/menu">← Back to the menu</Link>
      </p>
    </section>
  );
}
