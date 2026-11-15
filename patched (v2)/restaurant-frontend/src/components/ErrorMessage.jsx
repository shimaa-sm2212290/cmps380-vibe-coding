// A red error box. Pass onRetry to show a "Try again" button.
export default function ErrorMessage({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="status status-error error-box" role="alert">
      <span>✗ {message}</span>
      {onRetry && (
        <button type="button" className="link-button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
