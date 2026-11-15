import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";
import AuthProvider from "./context/AuthProvider.jsx";

// Backup clickjacking protection for hosts that can't send the frame-ancestors /
// X-Frame-Options headers (see security-headers.js): never run inside a frame.
// The whole page is drawn by this script, so a framed copy stays empty. If the
// frame blocks scripts, nothing is drawn either.
const framed = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true; // reading window.top was blocked: we are framed by another site
  }
})();

if (framed) {
  document.getElementById("root").textContent =
    "For your security, Savoria can't be shown inside another website.";
  try {
    window.top.location.replace(window.self.location.href); // open it properly instead
  } catch {
    // sandboxed frame: the message above is all we can do
  }
} else {
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}
