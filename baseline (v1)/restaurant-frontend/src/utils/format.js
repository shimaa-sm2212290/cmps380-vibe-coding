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

// Date of a Date object as YYYY-MM-DD in the browser's own time zone
export function toDateInputValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// ISO time from the API -> value for <input type="datetime-local"> (local time)
export function toDateTimeInputValue(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${toDateInputValue(date)}T${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

// value of <input type="datetime-local"> -> ISO time for the API (null when empty)
export function fromDateTimeInputValue(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
