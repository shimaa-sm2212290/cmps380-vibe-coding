import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import MenuItemCard from "../components/MenuItemCard";

export default function MenuPage() {
  const [items, setItems] = useState([]);
  // Filters live in the address (?category=food&search=cola), so going back from a
  // detail page keeps them.
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get("category") || ""; // "" = all, "food" or "drink"
  const search = searchParams.get("search") || "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0); // bump to try again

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
        setItems([]);
        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [category, search, reload]);

  function updateFilter(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    setSearchParams(next, { replace: true });
  }

  return (
    <section>
      <h1>Menu</h1>

      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by name…"
          value={search}
          onChange={(event) => updateFilter("search", event.target.value)}
        />
        <select value={category} onChange={(event) => updateFilter("category", event.target.value)}>
          <option value="">All categories</option>
          <option value="food">Food</option>
          <option value="drink">Drinks</option>
        </select>
      </div>

      <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />
      {loading && !error && <Spinner label="Loading the menu…" />}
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
