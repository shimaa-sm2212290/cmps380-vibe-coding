import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { homePathForRole } from "../context/roles";
import { getErrorMessage } from "../api/client";

export default function LoginPage() {
  const { user, login, logout } = useAuth();
  const location = useLocation();
  // set when a logged-in user was sent here because the page needs another role
  const deniedPath = location.state?.denied;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signedInHere, setSignedInHere] = useState(false);

  // Logged in, but this account may not open the page it asked for
  if (user && deniedPath && !signedInHere) {
    return (
      <div className="auth-card">
        <h1>No access</h1>
        <p role="alert" className="status status-error">
          ✗ Your account ({user.role}) cannot open <code>{deniedPath}</code>.
        </p>
        <p>
          <Link className="button" to={homePathForRole(user.role)}>
            Go to my page
          </Link>
        </p>
        <p className="muted">
          Need a different account?{" "}
          <button type="button" className="link-button" onClick={logout}>
            Log out
          </button>{" "}
          and log in again.
        </p>
      </div>
    );
  }

  // Already logged in (or just logged in): go to the page for this role.
  if (user) return <Navigate to={homePathForRole(user.role)} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    setSignedInHere(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(getErrorMessage(err));
      setSignedInHere(false);
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-card">
      <h1>Log in</h1>
      <form className="form" onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        <Link to="/forgot-password" className="forgot-link">
          Forgot password?
        </Link>
        {error && <p role="alert" className="status status-error">{error}</p>}
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="muted">
        New here? <Link to="/register">Create an account</Link>
      </p>
    </div>
  );
}
