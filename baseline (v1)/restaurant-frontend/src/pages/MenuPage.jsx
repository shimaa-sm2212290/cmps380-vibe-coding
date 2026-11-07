import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../api/client";
import MenuItemCard from "../components/MenuItemCard";

export default function MenuPage() {
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState(""); // "" = all, "food" or "drink"
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    // Wait 300 ms after the last keystroke before asking the API
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await api.get("/menu", {
          params: {
            category: category || undefined,
            search: search.trim() || undefined,
          },
          signal: controller.signal,
        });
        setItems(response.data);
      } catch (err) {
        if (controller.signal.aborted) return; // a newer request replaced this one
        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [category, search]);

  return (
    <section>
      <h1>Menu</h1>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by name…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All categories</option>
          <option value="food">Food</option>
          <option value="drink">Drinks</option>
        </select>
      </div>

      {error && <p className="status status-error">✗ {error}</p>}
      {loading && !error && <p className="muted">Loading the menu…</p>}
      {!loading && !error && items.length === 0 && (
        <p className="muted">No menu items found.</p>
      )}

      <div className="grid">
        {items.map((item) => (
          <MenuItemCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}
