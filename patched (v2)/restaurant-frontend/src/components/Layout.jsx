import { Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "./ErrorBoundary";
import Footer from "./Footer";
import Navbar from "./Navbar";

export default function Layout() {
  const location = useLocation();
  return (
    <div className="app-shell">
      <Navbar />
      <main className="container app-main">
        {/* key: a new address gives the page a fresh start after a crash */}
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
