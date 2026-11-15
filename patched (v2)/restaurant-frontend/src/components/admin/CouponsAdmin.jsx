import ErrorMessage from "../ErrorMessage";
import Spinner from "../Spinner";
import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/client";
import {
  formatDateTime,
  fromDateTimeInputValue,
  toDateTimeInputValue,
} from "../../utils/format";

const EMPTY_FORM = { code: "", percent_off: "", max_uses: "", expires_at: "", active: true };

function isExpired(coupon) {
  return Boolean(coupon.expires_at) && new Date(coupon.expires_at) <= new Date();
}

export default function CouponsAdmin() {
  const [coupons, setCoupons] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0); // bump to try again

  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createMessage, setCreateMessage] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(EMPTY_FORM);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [rowError, setRowError] = useState({ id: null, message: "" });

  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/coupons", { signal: controller.signal })
      .then((res) => setCoupons(res.data))
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  async function createCoupon(e) {
    e.preventDefault();
    setCreateError("");
    setCreateMessage("");
    setCreating(true);
    try {
      const body = {
        code: form.code.trim(),
        percent_off: Number(form.percent_off),
        active: form.active,
      };
      if (form.max_uses !== "") body.max_uses = Number(form.max_uses);
      const expires = fromDateTimeInputValue(form.expires_at);
      if (expires) body.expires_at = expires;
      const res = await api.post("/coupons", body);
      setCoupons((current) => [res.data, ...current]);
      setForm(EMPTY_FORM);
      setCreateMessage(`Coupon ${res.data.code} created.`);
    } catch (err) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  function startEdit(coupon) {
    setEditingId(coupon.id);
    setConfirmDeleteId(null);
    setRowError({ id: null, message: "" });
    setDraft({
      code: coupon.code,
      percent_off: String(coupon.percent_off),
      max_uses: coupon.max_uses === null ? "" : String(coupon.max_uses),
      expires_at: toDateTimeInputValue(coupon.expires_at),
      active: coupon.active,
    });
  }

  async function saveEdit(coupon) {
    setBusyId(coupon.id);
    setRowError({ id: null, message: "" });
    try {
      const res = await api.patch(`/coupons/${coupon.id}`, {
        percent_off: Number(draft.percent_off),
        active: draft.active,
        // empty = no limit / no expiry
        max_uses: draft.max_uses === "" ? null : Number(draft.max_uses),
        expires_at: fromDateTimeInputValue(draft.expires_at),
      });
      setCoupons((current) => current.map((c) => (c.id === coupon.id ? res.data : c)));
      setEditingId(null);
    } catch (err) {
      setRowError({ id: coupon.id, message: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteCoupon(coupon) {
    setBusyId(coupon.id);
    setRowError({ id: null, message: "" });
    try {
      await api.delete(`/coupons/${coupon.id}`);
      setCoupons((current) => current.filter((c) => c.id !== coupon.id));
      setConfirmDeleteId(null);
    } catch (err) {
      setRowError({ id: coupon.id, message: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <form className="form panel" onSubmit={createCoupon}>
        <h2>New coupon</h2>
        <div className="form-grid">
          <label>
            Code
            <input
              type="text"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              minLength={3}
              maxLength={50}
              pattern="[A-Za-z0-9_\-]+"
              title="Letters, digits, - and _ (3 to 50 characters)"
              required
            />
          </label>
          <label>
            Percent off (1–100)
            <input
              type="number"
              min={1}
              max={100}
              value={form.percent_off}
              onChange={(e) => setForm({ ...form, percent_off: e.target.value })}
              required
            />
          </label>
          <label>
            Max uses (optional)
            <input
              type="number"
              min={1}
              value={form.max_uses}
              onChange={(e) => setForm({ ...form, max_uses: e.target.value })}
            />
          </label>
          <label>
            Expires (optional)
            <input
              type="datetime-local"
              value={form.expires_at}
              onChange={(e) => setForm({ ...form, expires_at: e.target.value })}
            />
          </label>
        </div>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
          Active
        </label>
        {createError && <p role="alert" className="status status-error">✗ {createError}</p>}
        {createMessage && <p className="status status-ok">✓ {createMessage}</p>}
        <div>
          <button className="button" type="submit" disabled={creating}>
            {creating ? "Creating…" : "Create coupon"}
          </button>
        </div>
      </form>

      <h2>All coupons</h2>
      <ErrorMessage
        message={loadError}
        onRetry={() => {
          setLoadError("");
          setReload((n) => n + 1);
        }}
      />
      {!coupons && !loadError && <Spinner label="Loading coupons…" />}
      {coupons && coupons.length === 0 && <p className="muted">No coupons yet.</p>}

      {coupons && coupons.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>% off</th>
                <th>Status</th>
                <th>Expires</th>
                <th>Used</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => {
                const editing = editingId === c.id;
                const busy = busyId === c.id;
                return (
                  <tr key={c.id} data-coupon-id={c.id}>
                    <td>
                      <strong>{c.code}</strong>
                    </td>
                    {editing ? (
                      <>
                        <td>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={draft.percent_off}
                            onChange={(e) => setDraft({ ...draft, percent_off: e.target.value })}
                            aria-label="Percent off"
                            className="input-narrow"
                          />
                        </td>
                        <td>
                          <label className="checkbox-row">
                            <input
                              type="checkbox"
                              checked={draft.active}
                              onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                            />
                            Active
                          </label>
                        </td>
                        <td>
                          <input
                            type="datetime-local"
                            value={draft.expires_at}
                            onChange={(e) => setDraft({ ...draft, expires_at: e.target.value })}
                            aria-label="Expires"
                          />
                        </td>
                        <td>
                          {c.times_used} /{" "}
                          <input
                            type="number"
                            min={1}
                            value={draft.max_uses}
                            onChange={(e) => setDraft({ ...draft, max_uses: e.target.value })}
                            placeholder="∞"
                            aria-label="Max uses"
                            className="input-narrow"
                          />
                        </td>
                        <td className="table-actions">
                          <button
                            type="button"
                            className="button button-small"
                            onClick={() => saveEdit(c)}
                            disabled={busy}
                          >
                            {busy ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => setEditingId(null)}
                            disabled={busy}
                          >
                            Cancel
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td>{c.percent_off}%</td>
                        <td>
                          {!c.active ? (
                            <span className="badge badge-completed">inactive</span>
                          ) : isExpired(c) ? (
                            <span className="badge badge-cancelled">expired</span>
                          ) : (
                            <span className="badge badge-ready">active</span>
                          )}
                        </td>
                        <td>{c.expires_at ? formatDateTime(c.expires_at) : "never"}</td>
                        <td>
                          {c.times_used}
                          {c.max_uses !== null ? ` / ${c.max_uses}` : ""}
                        </td>
                        <td className="table-actions">
                          {confirmDeleteId === c.id ? (
                            <>
                              <button
                                type="button"
                                className="button button-small button-danger"
                                onClick={() => deleteCoupon(c)}
                                disabled={busy}
                              >
                                {busy ? "Deleting…" : "Yes, delete"}
                              </button>
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={busy}
                              >
                                Keep
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="button button-small"
                                onClick={() => startEdit(c)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => {
                                  setConfirmDeleteId(c.id);
                                  setEditingId(null);
                                  setRowError({ id: null, message: "" });
                                }}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rowError.message && (
            <p role="alert" className="status status-error">
              ✗ {rowError.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
