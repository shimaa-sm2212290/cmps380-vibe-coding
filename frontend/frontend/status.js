// Order statuses: labels, the happy-path steps, and the coloured badge.

export const STEPS = ["pending", "preparing", "ready", "completed"];

const LABELS = {
  pending: "Pending",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function toStatus(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function statusLabel(status) {
  if (LABELS[status]) return LABELS[status];
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
}

// No more changes are expected after these.
export function isFinal(status) {
  return status === "completed" || status === "cancelled";
}

// The badge always carries the status as text, so colour is never the only cue.
export function statusBadge(status) {
  const badge = document.createElement("span");
  badge.className = `status status--${LABELS[status] ? status : "other"}`;
  badge.textContent = statusLabel(status);
  return badge;
}
