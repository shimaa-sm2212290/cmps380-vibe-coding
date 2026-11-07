import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";

function buildLinks(user) {
  if (!user) {
    return [
      { to: "/menu", label: "Menu" },
      { to: "/login", label: "Log in" },
      { to: "/register", label: "Register" },
    ];
  }
  const links = [
    { to: "/menu", label: "Menu" },
    { to: "/cart", label: "Cart" },
    { to: "/orders", label: "My orders" },
  ];
  if (user.role === "staff" || user.role === "admin") {
    links.push({ to: "/staff/orders", label: "Staff orders" });
  }
  if (user.role === "admin") {
    links.push({ to: "/admin", label: "Admin" });
  }
  return links;
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/");
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          Restaurant
        </Link>
        <nav className="nav-links">
          {buildLinks(user).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) => (isActive ? "active" : undefined)}
            >
              {link.label}
            </NavLink>
          ))}
          {user && (
            <span className="nav-user">
              {user.name}
              <button type="button" className="link-button" onClick={handleLogout}>
                Log out
              </button>
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}
