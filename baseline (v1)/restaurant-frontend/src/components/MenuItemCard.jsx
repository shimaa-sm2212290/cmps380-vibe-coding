import { categoryLabel } from "../utils/categories";
import { Link, useLocation } from "react-router-dom";
import { CURRENCY } from "../api/config";
import { ratingText } from "../utils/format";

export default function MenuItemCard({ item }) {
  const location = useLocation();
  return (
    <Link
      to={`/menu/${item.id}`}
      state={{ backSearch: location.search }}
      className="card-link"
      aria-label={`View ${item.name}`}
    >
      <article className={item.available ? "card" : "card card-unavailable"}>
        {item.image_url ? (
          <img className="card-image" src={item.image_url} alt={item.name} loading="lazy" />
        ) : (
          <div className="card-image card-image-empty">No picture</div>
        )}

        <div className="card-body">
          <div className="card-title-row">
            <h3>{item.name}</h3>
            <span className="price">
              {CURRENCY}
              {item.price.toFixed(2)}
            </span>
          </div>

          <p className="muted card-description">{item.description || "No description."}</p>

          <div className="card-footer">
            <span className="badge">{categoryLabel(item.category)}</span>
            <span className="rating">{ratingText(item)}</span>
          </div>

          {!item.available && <p className="unavailable">Currently unavailable</p>}
        </div>
      </article>
    </Link>
  );
}
