import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import Logo from "./Logo";

// Which links each kind of visitor sees
function buildLinks(user) {
  if (!user) {
    return [
      { to: "/menu", label: "Menu" },
      { to: "/login", label: "Login" },
      { to: "/register", label: "Register" },
    ];
  }
  const profile = { to: "/profile", label: "My Profile" }; // every logged-in user
  if (user.role === "admin") {
    return [
      { to: "/menu", label: "Menu" },
      { to: "/staff/orders", label: "Staff" },
      { to: "/admin", label: "Admin" },
      profile,
    ];
  }
  if (user.role === "staff") {
    return [{ to: "/menu", label: "Menu" }, { to: "/staff/orders", label: "Staff" }, profile];
  }
  return [
    { to: "/menu", label: "Menu" },
    { to: "/cart", label: "Cart" },
    { to: "/orders", label: "My Orders" },
    profile,
  ];
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false); // phone menu open?

  function handleLogout() {
    setOpen(false);
    logout();
    navigate("/login");
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <Logo size={26} />
          Savoria
        </Link>

        <button
          type="button"
          className="nav-toggle"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "✕" : "☰"}
        </button>

        <nav id="main-nav" className={open ? "nav-links nav-open" : "nav-links"}>
          {buildLinks(user).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "active" : undefined)}
            >
              {link.label}
            </NavLink>
          ))}
          {user && (
            <span className="nav-user">
              <span className="nav-name">{user.name}</span>
              <button type="button" className="button button-small" onClick={handleLogout}>
                Logout
              </button>
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}
