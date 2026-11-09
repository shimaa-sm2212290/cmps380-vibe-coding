import { useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(""); // the answer of the server once the request worked

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await api.post("/auth/forgot-password", { email: email.trim() });
      setMessage(res.data.message);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-card">
      <h1>Forgot your password?</h1>

      {message ? (
        <>
          <p className="status status-ok">{message}</p>
          <p className="muted">
            Emails are not sent yet. For now the reset link is printed in the backend&apos;s
            console (the terminal where the server runs). Copy the token from that link.
          </p>
          <p>
            <Link className="button" to="/reset-password">
              I have my reset token
            </Link>
          </p>
          <p className="muted">
            <button type="button" className="link-button" onClick={() => setMessage("")}>
              Use a different email
            </button>
          </p>
        </>
      ) : (
        <>
          <p className="muted">Enter your email and we will create a reset link for you.</p>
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
            {error && <p role="alert" className="status status-error">{error}</p>}
            <button className="button" type="submit" disabled={submitting}>
              {submitting ? "Sending…" : "Send reset link"}
            </button>
          </form>
          <p className="muted">
            Already have a token? <Link to="/reset-password">Reset your password</Link>
          </p>
        </>
      )}

      <p className="muted">
        <Link to="/login">← Back to log in</Link>
      </p>
    </div>
  );
}
