// Formatting helpers for money and dates.

const DEFAULT_CURRENCY = "USD";

/**
 * Format an amount as money in the user's locale.
 * formatMoney(1234.5)          -> "$1,234.50"
 * formatMoney(10, "EUR")       -> "€10.00"
 */
export function formatMoney(amount, currency = DEFAULT_CURRENCY, locale) {
  const value = Number(amount);
  if (amount === null || amount === undefined || amount === "" || Number.isNaN(value)) return "—";
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
  } catch {
    // Unknown currency code: fall back to a plain number with the code.
    return `${value.toFixed(2)} ${currency}`;
  }
}

// Date-only strings ("2026-11-06") are parsed as local dates so they never shift
// a day. Date-times without a timezone are treated as UTC (the usual server
// default), then shown in the user's local time.
export function parseDate(input) {
  if (input instanceof Date) return input;
  if (typeof input !== "string") return new Date(input);

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }

  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(input);
  const looksLikeDateTime = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(input);
  return new Date(looksLikeDateTime && !hasZone ? `${input.replace(" ", "T")}Z` : input);
}

/**
 * Format a date in the user's local timezone and locale.
 * formatDate("2026-11-06")                    -> "Nov 6, 2026"
 * formatDate("2026-11-06T14:30:00Z", { time: true }) -> "Nov 6, 2026, 5:30 PM"
 */
export function formatDate(input, { time = false, locale } = {}) {
  if (input === null || input === undefined || input === "") return "—";
  const date = parseDate(input);
  if (Number.isNaN(date.getTime())) return "—";

  const options = { year: "numeric", month: "short", day: "numeric" };
  if (time) Object.assign(options, { hour: "numeric", minute: "2-digit" });
  return new Intl.DateTimeFormat(locale, options).format(date);
}

/**
 * Time of day for today's dates, date + time for older ones.
 * formatTime("2026-11-06T14:30:00Z") -> "5:30 PM" (in the viewer's timezone)
 */
export function formatTime(input, { locale } = {}) {
  if (input === null || input === undefined || input === "") return "—";
  const date = parseDate(input);
  if (Number.isNaN(date.getTime())) return "—";

  const sameDay = date.toDateString() === new Date().toDateString();
  const options = sameDay
    ? { hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
  return new Intl.DateTimeFormat(locale, options).format(date);
}

/** "just now", "12 min ago", "3 h ago", "2 d ago" */
export function timeAgo(input, now = Date.now()) {
  if (input === null || input === undefined || input === "") return "";
  const date = parseDate(input);
  if (Number.isNaN(date.getTime())) return "";

  const minutes = Math.floor((now - date.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}
