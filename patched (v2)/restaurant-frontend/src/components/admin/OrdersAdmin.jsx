import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/client";
import { formatDateTime, money } from "../../utils/format";
import DeliveryDetails from "../DeliveryDetails";
import ErrorMessage from "../ErrorMessage";
import Spinner from "../Spinner";
import StatusBadge from "../StatusBadge";

const PAGE_SIZE = 50;
const STATUSES = ["pending", "preparing", "ready", "completed", "cancelled"];

export default function OrdersAdmin() {
  const [status, setStatus] = useState(""); // "" = all
  const [sort, setSort] = useState("newest");
  const key = `${status}|${sort}`;

  // The list is stored with the filters it was loaded for
  const [result, setResult] = useState({ key: null, orders: [], hasMore: false, error: "" });
  const [reload, setReload] = useState(0); // bump to try again
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/admin/orders", {
        params: { status: status || undefined, sort, limit: PAGE_SIZE },
        signal: controller.signal,
      })
      .then((res) =>
        setResult({ key, orders: res.data, hasMore: res.data.length === PAGE_SIZE, error: "" })
      )
      .catch((err) => {
        if (!controller.signal.aborted) {
          setResult({ key, orders: [], hasMore: false, error: getErrorMessage(err) });
        }
      });
    return () => controller.abort();
  }, [key, status, sort, reload]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const res = await api.get("/admin/orders", {
        params: {
          status: status || undefined,
          sort,
          limit: PAGE_SIZE,
          offset: result.orders.length,
        },
      });
      setResult((current) => ({
        ...current,
        orders: [...current.orders, ...res.data],
        hasMore: res.data.length === PAGE_SIZE,
      }));
    } catch (err) {
      setResult((current) => ({ ...current, error: getErrorMessage(err) }));
    } finally {
      setLoadingMore(false);
    }
  }

  const loading = result.key !== key;

  return (
    <div>
      <div className="toolbar">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort orders">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>

      {loading && <Spinner label="Loading orders…" />}
      {!loading && (
        <ErrorMessage
          message={result.error}
          onRetry={() => {
            setResult({ key: null, orders: [], hasMore: false, error: "" });
            setReload((n) => n + 1);
          }}
        />
      )}
      {!loading && !result.error && result.orders.length === 0 && (
        <p className="muted">No orders found.</p>
      )}

      <ul className="order-list">
        {!loading &&
          result.orders.map((order) => (
            <li key={order.id} className="staff-order" data-order-id={order.id}>
              <div className="order-card-top">
                <strong>Order #{order.id}</strong>
                <StatusBadge status={order.status} />
                <span>{order.customer.name}</span>
                <span className="muted order-card-date">{formatDateTime(order.created_at)}</span>
              </div>

              <ul className="staff-order-items">
                {order.items.map((line) => (
                  <li key={line.id}>
                    {line.quantity} × {line.item_name}
                    {line.customization_notes && (
                      <span className="muted"> — {line.customization_notes}</span>
                    )}
                  </li>
                ))}
              </ul>

              <DeliveryDetails order={order} />

              <strong>
                {money(order.total_price)}
                {order.coupon_code && <span className="muted"> ({order.coupon_code})</span>}
              </strong>
            </li>
          ))}
      </ul>

      {!loading && result.hasMore && (
        <button type="button" className="button" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
