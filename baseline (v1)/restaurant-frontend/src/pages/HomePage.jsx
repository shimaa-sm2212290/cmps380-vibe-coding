import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ErrorMessage from "../components/ErrorMessage";
import Logo from "../components/Logo";
import MenuItemCard from "../components/MenuItemCard";
import Spinner from "../components/Spinner";

const FEATURED_COUNT = 4;

const CATEGORIES = [
  { value: "food", title: "Food", text: "Starters, mains and desserts", icon: "🍽️" },
  { value: "drink", title: "Drinks", text: "Cold drinks, coffee and more", icon: "🥤" },
];

// The most reviewed and best rated items first
function pickFeatured(items) {
  return [...items]
    .sort(
      (a, b) =>
        b.review_count - a.review_count || (b.average_rating ?? 0) - (a.average_rating ?? 0)
    )
    .slice(0, FEATURED_COUNT);
}

export default function HomePage() {
  const [featured, setFeatured] = useState(null); // null = still loading
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0); // bump to try again

  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/menu", { params: { available: true }, signal: controller.signal })
      .then((res) => setFeatured(pickFeatured(res.data)))
      .catch((err) => {
        if (!controller.signal.aborted) setError(getErrorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  return (
    <div className="home">
      <section className="hero">
        <Logo size={56} className="hero-logo" />
        <h1 className="hero-title">Savoria</h1>
        <p className="hero-tagline">Fresh flavours, made to order. Pick your favourites and we start cooking.</p>
        <Link to="/menu" className="button button-light">
          Order now
        </Link>
      </section>

      <section className="home-section">
        <div className="section-head">
          <h2>Popular right now</h2>
          <Link to="/menu">See the full menu →</Link>
        </div>

        <ErrorMessage
          message={error}
          onRetry={() => {
            setError("");
            setReload((n) => n + 1);
          }}
        />
        {!featured && !error && <Spinner label="Loading our favourites…" />}
        {featured && featured.length === 0 && (
          <p className="muted">The menu is empty at the moment. Please come back soon.</p>
        )}
        {featured && featured.length > 0 && (
          <div className="featured-grid">
            {featured.map((item) => (
              <MenuItemCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>

      <section className="home-section">
        <h2>Browse by category</h2>
        <div className="category-grid">
          {CATEGORIES.map((c) => (
            <Link key={c.value} to={`/menu?category=${c.value}`} className="category-card">
              <span className="category-icon" aria-hidden="true">
                {c.icon}
              </span>
              <span>
                <strong>{c.title}</strong>
                <span className="muted category-text">{c.text}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
