import axios from "axios";
import { API_BASE_URL } from "./config";

// Where the login token will be stored once the login page is built.
export const TOKEN_KEY = "token";

// Every page uses this instance:  import api from "../api/client";  api.get("/menu")
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

// Send the login token (if there is one) with every request: Authorization: Bearer <token>
api.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  } catch {
    // browser storage can be blocked: just continue without a token
  }
  return config;
});

// Turns any axios error into a short message that can be shown to the user.
export function getErrorMessage(error) {
  if (!error.response) {
    return `Cannot reach the server at ${API_BASE_URL}. Is the backend running?`;
  }
  const detail = error.response.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg).join(". ");
  }
  return `Request failed (${error.response.status})`;
}

export default api;
