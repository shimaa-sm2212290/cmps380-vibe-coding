import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import StatusBadge from "../components/StatusBadge";
import { formatDateTime, money } from "../utils/format";

const PAGE_SIZE = 20;

function itemsSummary(order) {
  return order.items.map((line) => `${line.quantity} × ${line.item_name}`).join(", ");
}

export default function OrdersPage() {
  const [orders, setOrders] = useState(null); // null = still loading
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0); // bump to try again

  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/orders", { params: { limit: PAGE_SIZE, offset: 0 }, signal: controller.signal })
      .then((res) => {
        setOrders(res.data);
        setHasMore(res.data.length === PAGE_SIZE);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(getErrorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  async function loadMore() {
    setLoadingMore(true);
    setError("");
    try {
      const res = await api.get("/orders", {
        params: { limit: PAGE_SIZE, offset: orders.length },
      });
      setOrders((current) => [...current, ...res.data]);
      setHasMore(res.data.length === PAGE_SIZE);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section>
      <h1>My orders</h1>

      <ErrorMessage
        message={error}
        onRetry={() => {
          setError("");
          setReload((n) => n + 1);
        }}
      />
      {!orders && !error && <Spinner label="Loading your orders…" />}

      {orders && orders.length === 0 && (
        <>
          <p className="muted">You have not placed any orders yet.</p>
          <Link className="button" to="/menu">
            Browse the menu
          </Link>
        </>
      )}

      {orders && orders.length > 0 && (
        <ul className="order-list">
          {orders.map((order) => (
            <li key={order.id}>
              <Link to={`/orders/${order.id}`} className="order-card">
                <div className="order-card-top">
                  <strong>Order #{order.id}</strong>
                  <StatusBadge status={order.status} />
                  <span className="muted order-card-date">{formatDateTime(order.created_at)}</span>
                </div>
                <p className="order-card-items">{itemsSummary(order)}</p>
                <strong>{money(order.total_price)}</strong>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <button type="button" className="button" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </section>
  );
}
