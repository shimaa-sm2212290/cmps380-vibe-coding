import { Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { homePathForRole } from "../context/roles";

// Shows the page only to logged-in users (optionally only to certain roles).
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();

  if (loading) return <p className="muted">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }
  return children;
}
