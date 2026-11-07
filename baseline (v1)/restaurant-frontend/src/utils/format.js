import { CURRENCY } from "../api/config";

// "★ 4.5 (12)" or "No reviews yet"
export function ratingText(item) {
  if (!item.review_count) return "No reviews yet";
  return `★ ${Number(item.average_rating).toFixed(1)} (${item.review_count})`;
}

export function formatDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

export function money(amount) {
  return `${CURRENCY}${Number(amount).toFixed(2)}`;
}

export function formatDateTime(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}
