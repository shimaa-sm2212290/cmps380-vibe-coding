import axios from "axios";
import { API_BASE_URL } from "./config";

export const TOKEN_KEY = "token";
export const AUTH_EXPIRED_EVENT = "auth:expired";

// Kept in memory too, so the app still works if localStorage is blocked.
let memoryToken = null;

export function getToken() {
  if (memoryToken) return memoryToken;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  memoryToken = token || null;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage not available: the in-memory copy is still used
  }
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

// Send "Authorization: Bearer <token>" on every request.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the server says the token is no longer valid, forget it and tell the app.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && getToken() && !url.startsWith("/auth/")) {
      setToken(null);
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error) {
  if (error?.response) {
    const detail = error.response.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail.map((d) => d.msg).join("; ");
    }
    return `Request failed (${error.response.status})`;
  }
  if (error?.request) {
    return `Cannot reach the server at ${API_BASE_URL}. Is the backend running?`;
  }
  return error?.message || "Something went wrong";
}

export default api;
