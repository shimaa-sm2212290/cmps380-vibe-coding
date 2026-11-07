// "★ 4.5 (12)" or "No reviews yet"
export function ratingText(item) {
  if (!item.review_count) return "No reviews yet";
  return `★ ${Number(item.average_rating).toFixed(1)} (${item.review_count})`;
}

export function formatDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}
