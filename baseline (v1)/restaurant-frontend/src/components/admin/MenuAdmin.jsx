import { useEffect, useMemo, useState } from "react";
import api, { getErrorMessage } from "../../api/client";
import { CATEGORIES, categoryLabel } from "../../utils/categories";
import { money } from "../../utils/format";
import ErrorMessage from "../ErrorMessage";
import Spinner from "../Spinner";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // the backend allows 5 MB
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const EMPTY_FORM = {
  name: "",
  description: "",
  category: CATEGORIES[0].value,
  price: "",
  available: true,
};

// form values -> body for POST / PATCH
function toBody(form) {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    category: form.category,
    price: form.price.trim(),
    available: form.available,
  };
}

function ItemForm({ form, setForm, onSubmit, onCancel, submitLabel, busy, error }) {
  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="form-grid">
        <label>
          Name
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            maxLength={150}
            required
          />
        </label>
        <label>
          Category
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Price
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            required
          />
        </label>
      </div>
      <label>
        Description (optional)
        <textarea
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          maxLength={2000}
          rows={2}
        />
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={form.available}
          onChange={(e) => setForm({ ...form, available: e.target.checked })}
        />
        Available to order
      </label>
      <ErrorMessage message={error} />
      <div className="form-actions">
        <button className="button" type="submit" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="link-button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function MenuAdmin() {
  const [items, setItems] = useState(null); // null = still loading
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0); // bump to try again

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");
  const [addMessage, setAddMessage] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null); // item with a request in progress
  const [rowErrors, setRowErrors] = useState({}); // item id -> message

  useEffect(() => {
    const controller = new AbortController();
    // GET /menu with no "available" filter returns every item, also the unavailable ones
    api
      .get("/menu", { params: { limit: 200 }, signal: controller.signal })
      .then((res) => setItems(res.data))
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  const visible = useMemo(() => {
    if (!items) return [];
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!categoryFilter || i.category === categoryFilter) &&
        (!q || i.name.toLowerCase().includes(q))
    );
  }, [items, search, categoryFilter]);

  function setRowError(id, message) {
    setRowErrors((errors) => ({ ...errors, [id]: message }));
  }

  // replace one item in the list with the version the server sent back
  function replaceItem(updated) {
    setItems((current) => current.map((i) => (i.id === updated.id ? { ...i, ...updated } : i)));
  }

  // runs a request for one item, with busy state and error message
  async function runForItem(item, request, onSuccess) {
    setBusyId(item.id);
    setRowError(item.id, "");
    try {
      const res = await request();
      onSuccess(res);
    } catch (err) {
      // for example "This item appears in existing orders and can't be deleted..."
      setRowError(item.id, getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function addItem(e) {
    e.preventDefault();
    setAddError("");
    setAddMessage("");
    setAddBusy(true);
    try {
      const res = await api.post("/menu", toBody(addForm));
      setItems((current) => [...current, res.data]);
      setAddForm(EMPTY_FORM);
      setAddMessage(`“${res.data.name}” was added. You can now upload its picture below.`);
      setAdding(false);
    } catch (err) {
      setAddError(getErrorMessage(err));
    } finally {
      setAddBusy(false);
    }
  }

  function startEdit(item) {
    setEditingId(item.id);
    setConfirmDeleteId(null);
    setRowError(item.id, "");
    setEditForm({
      name: item.name,
      description: item.description || "",
      category: item.category,
      price: Number(item.price).toFixed(2),
      available: item.available,
    });
  }

  function saveEdit(e, item) {
    e.preventDefault();
    runForItem(
      item,
      () => api.patch(`/menu/${item.id}`, toBody(editForm)),
      (res) => {
        replaceItem(res.data);
        setEditingId(null);
      }
    );
  }

  function toggleAvailable(item) {
    runForItem(
      item,
      () => api.patch(`/menu/${item.id}`, { available: !item.available }),
      (res) => replaceItem(res.data)
    );
  }

  function deleteItem(item) {
    runForItem(item, () => api.delete(`/menu/${item.id}`), () => {
      setItems((current) => current.filter((i) => i.id !== item.id));
      setConfirmDeleteId(null);
    });
  }

  function uploadImage(item, event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be chosen again later
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setRowError(item.id, "Please choose a JPEG, PNG or WebP picture.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setRowError(item.id, "The picture is too big. The limit is 5 MB.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    runForItem(
      item,
      () => api.post(`/menu/${item.id}/image`, body, { timeout: 60000 }),
      (res) => replaceItem(res.data)
    );
  }

  function removeImage(item) {
    runForItem(
      item,
      () => api.delete(`/menu/${item.id}/image`),
      (res) => replaceItem(res.data)
    );
  }

  return (
    <div>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search menu items"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        {!adding && (
          <button
            type="button"
            className="button"
            onClick={() => {
              setAdding(true);
              setAddMessage("");
            }}
          >
            + Add item
          </button>
        )}
      </div>

      {adding && (
        <div className="panel">
          <h2>New menu item</h2>
          <ItemForm
            form={addForm}
            setForm={setAddForm}
            onSubmit={addItem}
            onCancel={() => {
              setAdding(false);
              setAddError("");
            }}
            submitLabel="Add item"
            busy={addBusy}
            error={addError}
          />
        </div>
      )}
      {addMessage && <p className="status status-ok">✓ {addMessage}</p>}

      <ErrorMessage
        message={loadError}
        onRetry={() => {
          setLoadError("");
          setReload((n) => n + 1);
        }}
      />
      {!items && !loadError && <Spinner label="Loading the menu…" />}
      {items && visible.length === 0 && (
        <p className="muted">{items.length === 0 ? "The menu is empty." : "No items match."}</p>
      )}

      <ul className="admin-items">
        {visible.map((item) => {
          const editing = editingId === item.id;
          const busy = busyId === item.id;
          return (
            <li key={item.id} className="admin-item" data-item-id={item.id}>
              <div className="admin-item-main">
                {item.image_url ? (
                  <img className="admin-thumb" src={item.image_url} alt={item.name} />
                ) : (
                  <div className="admin-thumb card-image-empty">No picture</div>
                )}

                {editing ? (
                  <div className="admin-item-edit">
                    <ItemForm
                      form={editForm}
                      setForm={setEditForm}
                      onSubmit={(e) => saveEdit(e, item)}
                      onCancel={() => setEditingId(null)}
                      submitLabel="Save changes"
                      busy={busy}
                      error=""
                    />
                  </div>
                ) : (
                  <div className="admin-item-info">
                    <strong>{item.name}</strong>
                    <span className="admin-item-meta">
                      <span className="badge">{categoryLabel(item.category)}</span>
                      <strong>{money(item.price)}</strong>
                      <span className={item.available ? "badge badge-ready" : "badge badge-cancelled"}>
                        {item.available ? "available" : "not available"}
                      </span>
                    </span>
                    {item.description && <span className="muted">{item.description}</span>}
                  </div>
                )}
              </div>

              {!editing && (
                <div className="admin-item-actions">
                  <button
                    type="button"
                    className="button button-small"
                    onClick={() => startEdit(item)}
                    disabled={busy}
                  >
                    Edit
                  </button>

                  <label
                    className={busy ? "button button-small file-button disabled" : "button button-small file-button"}
                  >
                    {item.image ? "Replace picture" : "Upload picture"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="visually-hidden"
                      onChange={(e) => uploadImage(item, e)}
                      disabled={busy}
                      aria-label={`${item.image ? "Replace" : "Upload"} picture for ${item.name}`}
                    />
                  </label>

                  {item.image && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => removeImage(item)}
                      disabled={busy}
                    >
                      Remove picture
                    </button>
                  )}

                  <button
                    type="button"
                    className="link-button"
                    onClick={() => toggleAvailable(item)}
                    disabled={busy}
                  >
                    {item.available ? "Mark not available" : "Mark available"}
                  </button>

                  {confirmDeleteId === item.id ? (
                    <>
                      <button
                        type="button"
                        className="button button-small button-danger"
                        onClick={() => deleteItem(item)}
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
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => {
                        setConfirmDeleteId(item.id);
                        setRowError(item.id, "");
                      }}
                      disabled={busy}
                    >
                      Delete
                    </button>
                  )}
                  {busy && confirmDeleteId !== item.id && <span className="muted">Working…</span>}
                </div>
              )}

              {rowErrors[item.id] && (
                <p role="alert" className="status status-error admin-item-error">
                  ✗ {rowErrors[item.id]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
