import { Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "./ErrorBoundary";
import Navbar from "./Navbar";

export default function Layout() {
  const location = useLocation();
  return (
    <>
      <Navbar />
      <main className="container">
        {/* key: a new address gives the page a fresh start after a crash */}
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </>
  );
}
