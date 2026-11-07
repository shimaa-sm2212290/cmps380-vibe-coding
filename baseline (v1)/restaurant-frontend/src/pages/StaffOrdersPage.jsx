import { useAuth } from "../context/useAuth";

export default function StaffOrdersPage() {
  const { user } = useAuth();
  return (
    <div>
      <h1>Staff orders</h1>
      <p className="muted">
        Signed in as {user.name} ({user.role}). The order list will be built here.
      </p>
    </div>
  );
}
