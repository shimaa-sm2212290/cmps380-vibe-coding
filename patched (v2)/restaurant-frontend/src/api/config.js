// The ONE place that knows where the backend lives.
//
// Default: http://127.0.0.1:8000
// To use another address (for example the backend runs on port 8001), either edit the
// fallback below, or create a file named ".env.local" in the project root containing
//     VITE_API_URL=http://127.0.0.1:8001
// and restart "npm run dev".
export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

// Symbol shown next to prices (the API sends plain numbers). Change it to your currency.
export const CURRENCY = "$";
