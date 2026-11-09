import DeliveryDetails from "../components/DeliveryDetails";
import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import StatusBadge from "../components/StatusBadge";
import { formatDateTime, money } from "../utils/format";

const POLL_INTERVAL_MS = 5000;
// the order will not change any more, so there is no need to keep asking
const FINAL_STATUSES = ["completed", "cancelled"];

export default function OrderPage() {
  const { id } = useParams();
  const location = useLocation();
  const justPlaced = Boolean(location.state?.justPlaced);
  // The result is stored with the id it belongs to, so an old order is never shown for a new address.
  const [result, setResult] = useState({ id: null, order: null, error: "", notFound: false });
  const [liveStatus, setLiveStatus] = useState(null); // { id, status }
  const [pollFailed, setPollFailed] = useState(false);
  const [reload, setReload] = useState(0); // bump to try again

  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  // 1. Load the whole order once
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
  }, [id, reload]);

  const loading = result.id !== id;
  const order = loading ? null : result.order;
  const status = liveStatus?.id === id ? liveStatus.status : order?.status;
  const orderLoaded = Boolean(order);
  const isFinal = FINAL_STATUSES.includes(status);

  // 2. Ask for the status every few seconds until the order is completed or cancelled
  useEffect(() => {
    if (!orderLoaded || isFinal) return undefined;
    const controller = new AbortController();

    const timer = setInterval(() => {
      if (document.hidden) return; // nobody is looking: wait
      api
        .get(`/orders/${encodeURIComponent(id)}/status`, { signal: controller.signal })
        .then((res) => {
          setLiveStatus({ id, status: res.data.status });
          setPollFailed(false);
        })
        .catch((err) => {
          if (!controller.signal.aborted && err.response?.status !== 401) setPollFailed(true);
        });
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [id, orderLoaded, isFinal]);

  async function cancelOrder() {
    setCancelError("");
    setCancelling(true);
    try {
      const res = await api.post(`/orders/${encodeURIComponent(id)}/cancel`);
      setResult({ id, order: res.data, error: "", notFound: false });
      setLiveStatus({ id, status: res.data.status });
      setConfirming(false);
    } catch (err) {
      setCancelError(getErrorMessage(err));
      setConfirming(false);
      // staff may have started the order in the meantime: show the real status
      api
        .get(`/orders/${encodeURIComponent(id)}/status`)
        .then((res) => setLiveStatus({ id, status: res.data.status }))
        .catch(() => {});
    } finally {
      setCancelling(false);
    }
  }

  return (
    <section>
      <p>
        <Link to="/orders">← My orders</Link>
      </p>

      {loading && <Spinner label="Loading the order…" />}
      {!loading && (
        <ErrorMessage
          message={result.error}
          onRetry={() => {
            setResult({ id: null, order: null, error: "", notFound: false });
            setReload((n) => n + 1);
          }}
        />
      )}
      {!loading && result.notFound && <p className="muted">This order does not exist.</p>}

      {order && (
        <>
          {justPlaced && (
            <p className="status status-ok">✓ Thank you! Your order has been placed.</p>
          )}

          <h1>Order #{order.id}</h1>
          <p className="order-status" aria-live="polite">
            <StatusBadge status={status} />{" "}
            <span className="muted">Placed {formatDateTime(order.created_at)}</span>
          </p>
          {!isFinal && !pollFailed && (
            <p className="muted live-note">The status updates by itself.</p>
          )}
          {pollFailed && (
            <p className="muted live-note">Cannot refresh the status right now. Trying again…</p>
          )}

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

          <h2>Delivery</h2>
          <DeliveryDetails order={order} />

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

          {cancelError && <p role="alert" className="status status-error">✗ {cancelError}</p>}

          {/* Only while the order is still pending (staff has not started it) */}
          {status === "pending" && (
            <div className="cart-actions">
              {!confirming ? (
                <button
                  type="button"
                  className="button button-danger"
                  onClick={() => setConfirming(true)}
                >
                  Cancel order
                </button>
              ) : (
                <>
                  <span>Cancel this order?</span>
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={cancelOrder}
                    disabled={cancelling}
                  >
                    {cancelling ? "Cancelling…" : "Yes, cancel it"}
                  </button>
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => setConfirming(false)}
                    disabled={cancelling}
                  >
                    Keep my order
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
