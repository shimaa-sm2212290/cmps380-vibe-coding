import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../api/client";
import { API_BASE_URL } from "../api/config";

// Calls GET /health once and shows whether the backend can be reached from the browser.
export default function ApiStatus() {
  const [state, setState] = useState({ status: "checking", message: "" });

  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/health", { signal: controller.signal })
      .then(() => setState({ status: "ok", message: "" }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ status: "error", message: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, []);

  if (state.status === "checking") {
    return <p className="status">Checking the backend…</p>;
  }
  if (state.status === "ok") {
    return (
      <p className="status status-ok">
        ✓ Backend connected ({API_BASE_URL})
      </p>
    );
  }
  return <p role="alert" className="status status-error">✗ {state.message}</p>;
}
