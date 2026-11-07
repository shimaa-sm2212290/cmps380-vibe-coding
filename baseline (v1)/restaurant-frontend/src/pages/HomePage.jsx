import { Link } from "react-router-dom";
import ApiStatus from "../components/ApiStatus";

export default function HomePage() {
  return (
    <section className="hero">
      <h1>Welcome to our restaurant</h1>
      <p className="muted">Browse the menu, add your favourites to the cart and order online.</p>
      <Link to="/menu" className="button">
        View the menu
      </Link>
      <ApiStatus />
    </section>
  );
}
