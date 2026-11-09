import { categoryLabel } from "../utils/categories";
import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { CURRENCY } from "../api/config";
import AddToCartForm from "../components/AddToCartForm";
import MyReview from "../components/MyReview";
import ReviewForm from "../components/ReviewForm";
import { useAuth } from "../context/useAuth";
import { formatDate, ratingText } from "../utils/format";

const PAGE_SIZE = 100; // the most reviews GET /menu/{id}/reviews returns per request

// The item details only carry the newest few reviews. If the customer's own review
// is older than that, page through the full list until it turns up.
async function findReviewByUser(itemId, userId, signal) {
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const res = await api.get(`/menu/${itemId}/reviews`, {
      params: { limit: PAGE_SIZE, offset },
      signal,
    });
    const found = res.data.find((r) => r.reviewer.id === userId);
    if (found) return found;
    if (res.data.length < PAGE_SIZE) return null;
  }
}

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

  // ---- the logged-in customer's own review of this item (if any) ----
  const inList = item && user ? item.reviews.find((r) => r.reviewer.id === user.id) : null;
  // not among the newest reviews, but the item has more reviews than are listed
  const needLookup = Boolean(item && user && !inList && item.review_count > item.reviews.length);
  const userId = user?.id;
  const scope = `${id}:${userId}`; // which item and which customer a lookup result belongs to
  const [lookup, setLookup] = useState({ scope: null, key: null, review: null, error: "" });

  useEffect(() => {
    if (!needLookup) return undefined;
    const key = `${scope}:${reloadCount}`;
    const controller = new AbortController();
    findReviewByUser(id, userId, controller.signal)
      .then((review) => setLookup({ scope, key, review, error: "" }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLookup({ scope, key, review: null, error: getErrorMessage(err) });
      });
    return () => controller.abort();
  }, [needLookup, scope, id, userId, reloadCount]);

  // During a refresh the last result stays on screen, so the review does not flash away.
  const lookupCurrent = needLookup && lookup.scope === scope;
  const lookupFresh = lookupCurrent && lookup.key === `${scope}:${reloadCount}`;
  const lookingUp = needLookup && (!lookupCurrent || (!lookupFresh && Boolean(lookup.error)));
  const lookupError = lookupFresh ? lookup.error : "";
  const myReview = inList || (lookupCurrent ? lookup.review : null);
  const reload = (removed = false) => {
    // a deleted review must not linger from the previous result
    if (removed === true) setLookup({ scope: null, key: null, review: null, error: "" });
    setReloadCount((c) => c + 1);
  };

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
                  <strong>{review.reviewer.name}</strong>
                  {user && review.reviewer.id === user.id && (
                    <span className="badge badge-you">You</span>
                  )}{" "}
                  <span className="rating">
                    {"★".repeat(review.rating)}
                    {"☆".repeat(5 - review.rating)}
                  </span>{" "}
                  <span className="muted">
                    {formatDate(review.created_at)}
                    {review.updated_at ? " (edited)" : ""}
                  </span>
                  {review.comment && <p>{review.comment}</p>}
                </li>
              ))}
            </ul>
          )}

          {user ? (
            lookingUp ? (
              <Spinner label="Checking your review…" />
            ) : lookupError ? (
              <ErrorMessage message={lookupError} onRetry={() => reload()} />
            ) : myReview ? (
              <MyReview key={myReview.id} review={myReview} onChanged={reload} />
            ) : (
              <ReviewForm itemId={item.id} onSubmitted={() => reload()} />
            )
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
