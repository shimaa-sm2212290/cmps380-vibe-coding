import { toStatus } from "./status.js";

function normalizeHistory(list) {
  if (!Array.isArray(list)) return [];
  return list.map((h) => ({
    status: toStatus(h.status),
    at: h.created_at ?? h.at ?? h.changed_at ?? h.timestamp ?? null,
  }));
}

// One row of GET /orders.
export function normalizeOrderSummary(data) {
  return {
    id: data.id ?? data.order_id,
    number: data.order_number ?? data.number ?? data.id,
    status: toStatus(data.status),
    total: Number(data.total) || 0,
    createdAt: data.created_at ?? null,
    itemCount: data.item_count ?? (Array.isArray(data.items) ? data.items.length : null),
  };
}

// Full order: POST /orders response and GET /orders/{id}.
export function normalizeOrder(data) {
  const lines = (data.items ?? data.lines ?? []).map((l) => {
    const quantity = Number(l.quantity) || 1;
    const unitPrice = Number(l.unit_price ?? l.price) || 0;
    return {
      name: l.name ?? l.item_name,
      quantity,
      unitPrice,
      lineTotal: Number(l.line_total ?? l.total ?? unitPrice * quantity),
      notes: l.notes ?? "",
    };
  });
  const subtotal = Number(data.subtotal ?? lines.reduce((n, l) => n + l.lineTotal, 0)) || 0;
  const discount = Number(data.discount) || 0;
  return {
    id: data.id ?? data.order_id,
    number: data.order_number ?? data.number ?? data.id,
    status: toStatus(data.status),
    history: normalizeHistory(data.history ?? data.timeline ?? data.status_history),
    createdAt: data.created_at ?? null,
    couponCode: data.coupon_code ?? data.coupon?.code ?? null,
    lines,
    subtotal,
    discount,
    total: Number(data.total ?? subtotal - discount),
  };
}

// GET /orders/{id}/status
export function normalizeStatusResponse(data) {
  return {
    status: toStatus(typeof data === "string" ? data : data?.status),
    history: normalizeHistory(data?.history ?? data?.timeline ?? data?.status_history),
  };
}
