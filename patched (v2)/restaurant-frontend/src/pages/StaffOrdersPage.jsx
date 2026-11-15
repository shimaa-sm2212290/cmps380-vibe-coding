import DeliveryDetails from "../components/DeliveryDetails";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import StatusBadge from "../components/StatusBadge";
import { formatDateTime, money } from "../utils/format";

const REFRESH_MS = 5000;
const LIMIT = 200; // the most the API returns in one call

const STATUS_FILTERS = ["pending", "preparing", "ready", "completed", "cancelled"];

// The button that moves an order one step forward
const NEXT_STEP = {
  pending: { status: "preparing", label: "Start preparing" },
  preparing: { status: "ready", label: "Mark ready" },
  ready: { status: "completed", label: "Mark completed" },
};

export default function StaffOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = STATUS_FILTERS.includes(searchParams.get("status"))
    ? searchParams.get("status")
    : "";
  const sort = searchParams.get("sort") === "oldest" ? "oldest" : "newest";
  const queryKey = `${statusFilter}|${sort}`;

  // The list is stored with the filter it was loaded for, so old results never show under new filters.
  const [result, setResult] = useState({ key: null, orders: [], error: "", updatedAt: null });
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [busyIds, setBusyIds] = useState([]); // orders being changed right now
  const [rowErrors, setRowErrors] = useState({}); // order id -> message

  // Counts status changes. A refresh that started before a change is thrown away,
  // so it cannot bring back the old status.
  const changeCount = useRef(0);

  const fetchOrders = useCallback(
    async (signal) => {
      const startedAt = changeCount.current;
      try {
        const res = await api.get("/staff/orders", {
          params: { status: statusFilter || undefined, sort, limit: LIMIT },
          signal,
        });
        if (signal.aborted || startedAt !== changeCount.current) return;
        setResult({ key: queryKey, orders: res.data, error: "", updatedAt: new Date() });
        setRefreshFailed(false);
      } catch (err) {
        if (signal.aborted) return;
        // keep the list we already have if only a refresh failed
        setResult((current) =>
          current.key === queryKey
            ? current
            : { key: queryKey, orders: [], error: getErrorMessage(err), updatedAt: null }
        );
        setRefreshFailed(true);
      }
    },
    [statusFilter, sort, queryKey]
  );

  // Load now, then again every few seconds (not while the tab is hidden)
  useEffect(() => {
    const controller = new AbortController();
    const first = setTimeout(() => fetchOrders(controller.signal), 0);
    const timer = setInterval(() => {
      if (!document.hidden) fetchOrders(controller.signal);
    }, REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      controller.abort();
    };
  }, [fetchOrders]);

  function updateParam(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    setSearchParams(next, { replace: true });
  }

  async function moveForward(order) {
    const step = NEXT_STEP[order.status];
    if (!step) return;
    changeCount.current += 1;
    setBusyIds((ids) => [...ids, order.id]);
    setRowErrors((errors) => ({ ...errors, [order.id]: "" }));
    try {
      const res = await api.patch(`/staff/orders/${order.id}/status`, { status: step.status });
      changeCount.current += 1;
      setResult((current) => ({
        ...current,
        orders: current.orders
          .map((o) => (o.id === order.id ? res.data : o))
          // with a status filter the order no longer belongs in the list
          .filter((o) => !statusFilter || o.status === statusFilter),
      }));
    } catch (err) {
      setRowErrors((errors) => ({ ...errors, [order.id]: getErrorMessage(err) }));
      // the order may have changed meanwhile (for example the customer cancelled): reload
      changeCount.current += 1;
      fetchOrders(new AbortController().signal);
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== order.id));
    }
  }

  const loading = result.key !== queryKey;
  const orders = loading ? [] : result.orders;

  return (
    <section>
      <h1>Staff orders</h1>

      <div className="toolbar">
        <select
          value={statusFilter}
          onChange={(e) => updateParam("status", e.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {STATUS_FILTERS.map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => updateParam("sort", e.target.value === "oldest" ? "oldest" : "")}
          aria-label="Sort orders"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>

      <p className="muted live-note">
        {result.updatedAt && !loading
          ? `Updates by itself every ${REFRESH_MS / 1000} seconds · last updated ${result.updatedAt.toLocaleTimeString()}`
          : "Loading…"}
        {refreshFailed && !loading && " · Cannot reach the server, trying again…"}
      </p>

      {!loading && result.error && <p role="alert" className="status status-error">✗ {result.error}</p>}
      {!loading && !result.error && orders.length === 0 && (
        <p className="muted">No orders found.</p>
      )}
      {orders.length === LIMIT && (
        <p className="muted">Showing the first {LIMIT} orders. Use a filter to narrow the list.</p>
      )}

      <ul className="order-list">
        {orders.map((order) => {
          const step = NEXT_STEP[order.status];
          const busy = busyIds.includes(order.id);
          return (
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

              <div className="staff-order-footer">
                <strong>
                  {money(order.total_price)}
                  {order.coupon_code && <span className="muted"> ({order.coupon_code})</span>}
                </strong>
                {step && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => moveForward(order)}
                    disabled={busy}
                  >
                    {busy ? "Saving…" : step.label}
                  </button>
                )}
              </div>

              {rowErrors[order.id] && (
                <p role="alert" className="status status-error">✗ {rowErrors[order.id]}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
