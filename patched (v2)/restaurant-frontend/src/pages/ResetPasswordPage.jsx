import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";

// The user may paste just the token, or the whole link from the console.
function extractToken(text) {
  const value = text.trim();
  const match = value.match(/[?&]token=([^&\s#]+)/);
  return match ? decodeURIComponent(match[1]) : value;
}

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  // opening the link from the console fills the token in automatically
  const [token, setToken] = useState(searchParams.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post("/auth/reset-password", {
        token: extractToken(token),
        new_password: password,
      });
      setDone(res.data.message);
      setPassword("");
      setConfirm("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="auth-card">
        <h1>Password changed</h1>
        <p className="status status-ok">{done}</p>
        <p>
          <Link className="button" to="/login">
            Log in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <h1>Set a new password</h1>
      <form className="form" onSubmit={handleSubmit}>
        <label>
          Reset token
          <textarea
            value={token}
            onChange={(e) => setToken(e.target.value)}
            rows={3}
            spellCheck={false}
            autoComplete="off"
            required
          />
          <span className="hint">Paste the token (or the whole link) from the backend console.</span>
        </label>
        <label>
          New password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
          <span className="hint">At least 8 characters</span>
        </label>
        <label>
          Repeat new password
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        {error && <p role="alert" className="status status-error">{error}</p>}
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Change password"}
        </button>
      </form>
      <p className="muted">
        No token yet? <Link to="/forgot-password">Ask for a reset link</Link>
      </p>
    </div>
  );
}
