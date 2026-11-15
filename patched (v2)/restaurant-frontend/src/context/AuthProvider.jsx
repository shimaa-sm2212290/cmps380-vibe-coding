import { useCallback, useEffect, useMemo, useState } from "react";
import api, { AUTH_EXPIRED_EVENT, getToken, setToken } from "../api/client";
import { AuthContext } from "./AuthContext";

const USER_KEY = "user";

function readStoredUser() {
  try {
    if (!getToken()) return null;
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function storeUser(user) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  const clearSession = useCallback(() => {
    setToken(null);
    storeUser(null);
    setUser(null);
  }, []);

  const saveSession = useCallback((data) => {
    setToken(data.access_token);
    storeUser(data.user);
    setUser(data.user);
    return data.user;
  }, []);

  // On page load: if a token is saved, check it with the server.
  useEffect(() => {
    if (!getToken()) return undefined;
    const controller = new AbortController();
    api
      .get("/users/me", { signal: controller.signal })
      .then((res) => {
        storeUser(res.data);
        setUser(res.data);
      })
      .catch((err) => {
        if (err.response?.status === 401) clearSession();
        // other errors (server down): keep the stored user
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clearSession]);

  // The axios interceptor fires this when a token is rejected.
  useEffect(() => {
    window.addEventListener(AUTH_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  // After the profile is saved: keep the new details (name, email, ...) in the app
  const updateUser = useCallback((updated) => {
    storeUser(updated);
    setUser(updated);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const res = await api.post("/auth/login", { email, password });
      return saveSession(res.data);
    },
    [saveSession]
  );

  // Log out on the server too, so the token stops working everywhere (not just
  // forgotten by this browser). The local session is cleared right away so the
  // UI never waits; the server call uses the token we just removed.
  const logout = useCallback(() => {
    const token = getToken();
    clearSession();
    if (!token) return Promise.resolve();
    return api
      .post("/auth/logout", null, { headers: { Authorization: `Bearer ${token}` } })
      .catch(() => {
        // already invalid / server unreachable: nothing more to do here
      });
  }, [clearSession]);

  const register = useCallback(
    async (name, email, password) => {
      const res = await api.post("/auth/register", { name, email, password });
      return saveSession(res.data);
    },
    [saveSession]
  );

  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateUser }),
    [user, loading, login, register, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
