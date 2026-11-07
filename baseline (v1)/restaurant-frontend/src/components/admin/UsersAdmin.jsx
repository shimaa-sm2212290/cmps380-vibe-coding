import ErrorMessage from "../ErrorMessage";
import Spinner from "../Spinner";
import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/client";
import { useAuth } from "../../context/useAuth";

const PAGE_SIZE = 50;
const ROLES = ["customer", "staff", "admin"];

export default function UsersAdmin() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState(""); // "" = all roles
  const key = `${role}|${search.trim()}`;

  // The list is stored with the filters it was loaded for
  const [result, setResult] = useState({ key: null, users: [], hasMore: false, error: "" });
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyIds, setBusyIds] = useState([]);
  const [rowErrors, setRowErrors] = useState({});

  const params = { role: role || undefined, search: search.trim() || undefined };

  useEffect(() => {
    const controller = new AbortController();
    // wait 300 ms after the last keystroke
    const timer = setTimeout(() => {
      api
        .get("/admin/users", {
          params: { role: role || undefined, search: search.trim() || undefined, limit: PAGE_SIZE },
          signal: controller.signal,
        })
        .then((res) =>
          setResult({ key, users: res.data, hasMore: res.data.length === PAGE_SIZE, error: "" })
        )
        .catch((err) => {
          if (!controller.signal.aborted) {
            setResult({ key, users: [], hasMore: false, error: getErrorMessage(err) });
          }
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, role, search]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const res = await api.get("/admin/users", {
        params: { ...params, limit: PAGE_SIZE, offset: result.users.length },
      });
      setResult((current) => ({
        ...current,
        users: [...current.users, ...res.data],
        hasMore: res.data.length === PAGE_SIZE,
      }));
    } catch (err) {
      setResult((current) => ({ ...current, error: getErrorMessage(err) }));
    } finally {
      setLoadingMore(false);
    }
  }

  async function changeUser(target, request) {
    setBusyIds((ids) => [...ids, target.id]);
    setRowErrors((errors) => ({ ...errors, [target.id]: "" }));
    try {
      const res = await request();
      setResult((current) => ({
        ...current,
        users: current.users
          .map((u) => (u.id === target.id ? res.data : u))
          // with a role filter, a user whose role changed no longer belongs here
          .filter((u) => !role || u.role === role),
      }));
    } catch (err) {
      setRowErrors((errors) => ({ ...errors, [target.id]: getErrorMessage(err) }));
    } finally {
      setBusyIds((ids) => ids.filter((id) => id !== target.id));
    }
  }

  function toggleActive(target) {
    changeUser(target, () =>
      api.patch(`/admin/users/${target.id}`, { is_active: !target.is_active })
    );
  }

  function changeRole(target, newRole) {
    if (newRole === target.role) return;
    changeUser(target, () => api.patch(`/admin/users/${target.id}/role`, { role: newRole }));
  }

  const loading = result.key !== key;

  return (
    <div>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search users"
        />
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r[0].toUpperCase() + r.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {loading && <Spinner label="Loading users…" />}
      {!loading && <ErrorMessage message={result.error} />}
      {!loading && !result.error && result.users.length === 0 && (
        <p className="muted">No users found.</p>
      )}

      {!loading && result.users.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {result.users.map((u) => {
                const isMe = u.id === me.id;
                const busy = busyIds.includes(u.id);
                return (
                  <tr key={u.id} data-user-id={u.id} className={u.is_active ? "" : "row-disabled"}>
                    <td>
                      {u.name} {isMe && <span className="muted">(you)</span>}
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        value={u.role}
                        onChange={(e) => changeRole(u, e.target.value)}
                        disabled={isMe || busy}
                        aria-label={`Role of ${u.name}`}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span className={u.is_active ? "badge badge-ready" : "badge badge-cancelled"}>
                        {u.is_active ? "active" : "disabled"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={u.is_active ? "button button-small button-danger" : "button button-small"}
                        onClick={() => toggleActive(u)}
                        disabled={isMe || busy}
                      >
                        {u.is_active ? "Disable" : "Enable"}
                      </button>
                      {rowErrors[u.id] && (
                        <p role="alert" className="status status-error table-error">✗ {rowErrors[u.id]}</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && result.hasMore && (
        <p>
          <button type="button" className="button" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </p>
      )}
    </div>
  );
}
