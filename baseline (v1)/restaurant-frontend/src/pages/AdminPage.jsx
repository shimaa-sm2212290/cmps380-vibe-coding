import { useAuth } from "../context/useAuth";

export default function AdminPage() {
  const { user } = useAuth();
  return (
    <div>
      <h1>Admin</h1>
      <p className="muted">
        Signed in as {user.name} ({user.role}). The admin tools will be built here.
      </p>
    </div>
  );
}
