import { paymentLabel } from "../utils/orders";

// Delivery address, phone and payment method of an order.
// Orders placed before these details existed have none: they show "Not provided".
export default function DeliveryDetails({ order }) {
  const phone = order.contact_phone;
  return (
    <dl className="delivery-details">
      <div>
        <dt>Delivery address</dt>
        <dd>{order.delivery_address || <span className="muted">Not provided</span>}</dd>
      </div>
      <div>
        <dt>Phone</dt>
        <dd>
          {phone ? (
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>
          ) : (
            <span className="muted">Not provided</span>
          )}
        </dd>
      </div>
      <div>
        <dt>Payment</dt>
        <dd>
          {order.payment_method ? (
            paymentLabel(order.payment_method)
          ) : (
            <span className="muted">Not provided</span>
          )}
        </dd>
      </div>
    </dl>
  );
}
