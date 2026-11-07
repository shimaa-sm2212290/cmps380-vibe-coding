// A small turning circle with a text. Use it while something is loading.
export default function Spinner({ label = "Loading…" }) {
  return (
    <div className="spinner-row" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  );
}
