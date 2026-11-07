import { useEffect } from "react";
import Logo from "./Logo";

const SPLASH_MS = 2500;

// Full-screen welcome. It closes by itself after about 2.5 seconds,
// or at once when the visitor clicks, taps or presses a key.
export default function SplashScreen({ onDone }) {
  useEffect(() => {
    const timer = setTimeout(onDone, SPLASH_MS);
    const onKey = () => onDone();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [onDone]);

  return (
    <div
      className="splash"
      onClick={onDone}
      role="button"
      tabIndex={0}
      aria-label="Welcome to Savoria. Click to continue."
    >
      <div className="splash-content">
        <Logo size={96} className="splash-logo" />
        <h1 className="splash-title">Savoria</h1>
        <p className="splash-tagline">Fresh flavours, made to order</p>
      </div>
      <p className="splash-hint">Click anywhere to continue</p>
    </div>
  );
}
