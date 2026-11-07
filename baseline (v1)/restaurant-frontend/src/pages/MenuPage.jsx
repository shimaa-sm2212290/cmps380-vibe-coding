import { CATEGORIES, categoryLabel, isCategory } from "../utils/categories";
import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import MenuItemCard from "../components/MenuItemCard";

export default function MenuPage() {
  const [items, setItems] = useState([]);
  // Filters live in the address (?category=hot_drink&search=cola), so going back from a
  // detail page keeps them.
  const [searchParams, setSearchParams] = useSearchParams();
  // "" = all, otherwise one of the six category values (anything else counts as "all")
  const categoryParam = searchParams.get("category") || "";
  const category = isCategory(categoryParam) ? categoryParam : "";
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
      </div>

      <div className="chips" role="group" aria-label="Filter by category">
        <button
          type="button"
          className={category === "" ? "chip chip-active" : "chip"}
          aria-pressed={category === ""}
          onClick={() => updateFilter("category", "")}
        >
          All
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            className={category === c.value ? "chip chip-active" : "chip"}
            aria-pressed={category === c.value}
            onClick={() => updateFilter("category", c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />
      {loading && !error && <Spinner label="Loading the menu…" />}
      {!loading && !error && items.length === 0 && (
        <p className="muted">
          No items found{category ? ` in ${categoryLabel(category)}` : ""}
          {search.trim() ? ` for “${search.trim()}”` : ""}.
        </p>
      )}

      <div className="grid">
        {items.map((item) => (
          <MenuItemCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}
