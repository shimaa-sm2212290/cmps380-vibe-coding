// How the customer says they will pay. `value` is what the backend uses.
export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
];

export function paymentLabel(value) {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;
}

// the same rules as the backend (so most mistakes are caught before sending)
export function isValidAddress(value) {
  return value.trim().length >= 5;
}

export function isValidPhone(value) {
  const phone = value.trim();
  const digits = phone.replace(/\D/g, "").length;
  return /^\+?[0-9 ()\-.]+$/.test(phone) && digits >= 7 && digits <= 15;
}
