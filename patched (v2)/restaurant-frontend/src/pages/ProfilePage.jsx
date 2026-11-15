import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../api/client";
import ErrorMessage from "../components/ErrorMessage";
import Spinner from "../components/Spinner";
import { useAuth } from "../context/useAuth";
import { isValidPhone } from "../utils/orders";

// profile from the API -> values of the form fields
function toForm(profile) {
  return {
    name: profile.name || "",
    email: profile.email || "",
    location: profile.location || "",
    phone: profile.phone || "",
    currentPassword: "", // only needed (and only sent) when the email changes
  };
}

export default function ProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null); // null = still loading
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0); // bump to try again

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(toForm({}));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/users/me", { signal: controller.signal })
      .then((res) => setProfile(res.data))
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  function startEdit() {
    setForm(toForm(profile));
    setSaveError("");
    setMessage("");
    setEditing(true);
  }

  const phoneProblem = form.phone.trim() !== "" && !isValidPhone(form.phone);
  const emailChanged =
    editing && profile && form.email.trim().toLowerCase() !== profile.email;
  const formValid =
    form.name.trim() !== "" &&
    form.email.trim() !== "" &&
    !phoneProblem &&
    (!emailChanged || form.currentPassword !== "");
  const changed =
    editing &&
    profile &&
    (form.name.trim() !== profile.name ||
      emailChanged ||
      form.location.trim() !== (profile.location || "") ||
      form.phone.trim() !== (profile.phone || ""));

  async function save(e) {
    e.preventDefault();
    if (!formValid) return;
    setSaveError("");
    setSaving(true);
    try {
      // an empty phone or location clears it on the server
      const body = {
        name: form.name.trim(),
        email: form.email.trim(),
        location: form.location.trim(),
        phone: form.phone.trim(),
      };
      // the server asks for the current password to confirm an email change
      if (emailChanged) body.current_password = form.currentPassword;
      const res = await api.patch("/users/me", body);
      setProfile(res.data);
      updateUser(res.data); // the navigation bar shows the new name at once
      setEditing(false);
      setMessage("Your profile was saved.");
    } catch (err) {
      setSaveError(getErrorMessage(err));
      setForm((f) => ({ ...f, currentPassword: "" })); // don't keep a wrong password around
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="profile">
      <h1>My Profile</h1>

      <ErrorMessage
        message={loadError}
        onRetry={() => {
          setLoadError("");
          setReload((n) => n + 1);
        }}
      />
      {!profile && !loadError && <Spinner label="Loading your profile…" />}

      {profile && !editing && (
        <div className="panel">
          {message && <p className="status status-ok">✓ {message}</p>}
          <dl className="profile-details">
            <div>
              <dt>Name</dt>
              <dd>{profile.name}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{profile.email}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{profile.location || <span className="muted">Not set</span>}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{profile.phone || <span className="muted">Not set</span>}</dd>
            </div>
            <div>
              <dt>Account type</dt>
              <dd>{profile.role}</dd>
            </div>
          </dl>
          <button type="button" className="button" onClick={startEdit}>
            Edit profile
          </button>
        </div>
      )}

      {profile && editing && (
        <form className="form panel" onSubmit={save}>
          <label>
            Name
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              maxLength={100}
              autoComplete="name"
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              autoComplete="email"
              required
            />
            <span className="hint">You will use this email to log in.</span>
          </label>
          {emailChanged && (
            <label>
              Current password
              <input
                type="password"
                value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                autoComplete="current-password"
                maxLength={1024}
                required
              />
              <span className="hint">Needed to confirm it&apos;s you before changing your email.</span>
            </label>
          )}
          <label>
            Location (optional)
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              maxLength={255}
              autoComplete="address-level2"
              placeholder="City or area, for example West Bay, Doha"
            />
          </label>
          <label>
            Phone number (optional)
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              maxLength={30}
              autoComplete="tel"
              inputMode="tel"
              placeholder="+974 5551 0001"
            />
            {phoneProblem && (
              <span className="field-error">Enter a phone number with 7 to 15 digits.</span>
            )}
          </label>

          {saveError && (
            <p role="alert" className="status status-error">
              ✗ {saveError}
            </p>
          )}

          <div className="form-actions">
            <button className="button" type="submit" disabled={saving || !formValid || !changed}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              className="link-button"
              onClick={() => setEditing(false)}
              disabled={saving}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
