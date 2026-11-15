import { Navigate, useLocation } from "react-router-dom";
import Spinner from "./Spinner";
import { useAuth } from "../context/useAuth";

// Shows the page only to logged-in users (optionally only to certain roles).
// Everyone else is sent to the login page.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner label="Checking your login…" />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (roles && !roles.includes(user.role)) {
    // logged in, but the wrong kind of account: the login page explains it
    return <Navigate to="/login" replace state={{ denied: location.pathname }} />;
  }
  return children;
}
