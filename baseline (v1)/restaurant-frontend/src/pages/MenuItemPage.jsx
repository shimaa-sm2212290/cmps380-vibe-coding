import { categoryLabel } from "../utils/categories";
import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { CURRENCY } from "../api/config";
import AddToCartForm from "../components/AddToCartForm";
import ReviewForm from "../components/ReviewForm";
import { useAuth } from "../context/useAuth";
import { formatDate, ratingText } from "../utils/format";

export default function MenuItemPage() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const [reloadCount, setReloadCount] = useState(0); // bump to reload after a new review
  // go back to the menu with the same search / category filter
  const backTo = `/menu${location.state?.backSearch || ""}`;
  // The result is stored together with the id it belongs to, so a stale result
  // is never shown after the address changes.
  const [result, setResult] = useState({ id: null, item: null, error: "", notFound: false });

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(`/menu/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((res) => setResult({ id, item: res.data, error: "", notFound: false }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        const status = err.response?.status;
        const notFound = status === 404 || status === 422;
        setResult({ id, item: null, error: notFound ? "" : getErrorMessage(err), notFound });
      });
    return () => controller.abort();
  }, [id, reloadCount]);

  const loading = result.id !== id;
  const { item, error, notFound } = loading
    ? { item: null, error: "", notFound: false }
    : result;

  return (
    <section>
      <p>
        <Link to={backTo}>← Back to the menu</Link>
      </p>

      {loading && <Spinner label="Loading…" />}
      <ErrorMessage message={error} onRetry={() => setReloadCount((c) => c + 1)} />
      {notFound && <p className="muted">This menu item does not exist.</p>}

      {item && (
        <>
          <div className="detail">
            {item.image_url ? (
              <img className="detail-image" src={item.image_url} alt={item.name} />
            ) : (
              <div className="detail-image card-image-empty">No picture</div>
            )}

            <div className="detail-info">
              <h1>{item.name}</h1>
              <p className="price detail-price">
                {CURRENCY}
                {item.price.toFixed(2)}
              </p>
              <p>
                <span className="badge">{categoryLabel(item.category)}</span>{" "}
                <span className="rating">{ratingText(item)}</span>
              </p>
              <p>{item.description || "No description."}</p>
              {!item.available && <p className="unavailable">Currently unavailable</p>}
              <AddToCartForm key={item.id} item={item} />
            </div>
          </div>

          <h2>
            Reviews <span className="rating">{ratingText(item)}</span>
          </h2>
          {item.reviews.length === 0 ? (
            <p className="muted">No reviews yet.</p>
          ) : (
            <ul className="reviews">
              {item.reviews.map((review) => (
                <li key={review.id}>
                  <strong>{review.reviewer.name}</strong>{" "}
                  <span className="rating">
                    {"★".repeat(review.rating)}
                    {"☆".repeat(5 - review.rating)}
                  </span>{" "}
                  <span className="muted">{formatDate(review.created_at)}</span>
                  {review.comment && <p>{review.comment}</p>}
                </li>
              ))}
            </ul>
          )}

          {user ? (
            <ReviewForm itemId={item.id} onSubmitted={() => setReloadCount((c) => c + 1)} />
          ) : (
            <p className="muted">
              <Link to="/login">Log in</Link> to leave a review.
            </p>
          )}
        </>
      )}
    </section>
  );
}
