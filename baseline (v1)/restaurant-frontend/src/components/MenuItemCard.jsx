import { CURRENCY } from "../api/config";

export default function MenuItemCard({ item }) {
  return (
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

        <p className="muted">{item.description || "No description."}</p>

        <div className="card-footer">
          <span className="badge">{item.category}</span>
          <span className="rating">
            {item.review_count > 0
              ? `★ ${item.average_rating} (${item.review_count})`
              : "No reviews yet"}
          </span>
        </div>

        {!item.available && <p className="unavailable">Currently unavailable</p>}
      </div>
    </article>
  );
}
