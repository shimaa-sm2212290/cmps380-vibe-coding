import { getToken, clearSession, redirectToLogin } from "./auth.js";

export const API_BASE = "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(message, status, detail) {
    super(message);
    this.name = "ApiError";
    this.status = status; // HTTP status, or 0 if the server was unreachable
    this.detail = detail; // raw `detail` from the response (string, array, ...)
  }
}

// FastAPI returns `detail` as a string, or as a list of validation errors (422).
function detailToMessage(detail, fallback) {
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc.filter((p) => p !== "body").join(".") : "";
        return field ? `${field}: ${d.msg}` : d.msg;
      })
      .join("; ");
  }
  return fallback;
}

async function parseBody(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text; // non-JSON body
  }
}

/**
 * Send a JSON request to the API.
 *
 * @param {string} method  HTTP method ("GET", "POST", ...)
 * @param {string} path    Path starting with "/", e.g. "/transactions"
 * @param {object} [body]  Sent as JSON when defined
 * @param {object} [options]
 * @param {object} [options.query]          Query-string params (null/undefined skipped)
 * @param {object} [options.headers]        Extra headers
 * @param {AbortSignal} [options.signal]    For cancelling the request
 * @param {boolean} [options.redirectOn401=true]
 *        Set false for calls like login, where a 401 means "wrong credentials"
 *        and should be shown to the user instead of redirecting.
 * @returns {Promise<any>} parsed response body (null for empty responses)
 * @throws {ApiError} with `.message` (the `detail`), `.status` and `.detail`
 */
export async function request(method, path, body, options = {}) {
  const { query, headers: extraHeaders, signal, redirectOn401 = true } = options;

  let url = API_BASE + path;
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params.append(key, value);
    }
    const qs = params.toString();
    if (qs) url += (url.includes("?") ? "&" : "?") + qs;
  }

  const headers = { Accept: "application/json", ...extraHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(url, {
      method: method.toUpperCase(),
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0, null);
  }

  const data = await parseBody(response);

  if (!response.ok) {
    const detail = data && typeof data === "object" ? data.detail : data;
    const message = detailToMessage(detail, `Request failed (${response.status})`);

    if (response.status === 401 && redirectOn401) {
      clearSession();
      redirectToLogin();
    }
    throw new ApiError(message, response.status, detail);
  }

  return data;
}
