import { useSearchParams } from "react-router-dom";
import UsersAdmin from "../components/admin/UsersAdmin";
import CouponsAdmin from "../components/admin/CouponsAdmin";
import SalesAdmin from "../components/admin/SalesAdmin";
import MenuAdmin from "../components/admin/MenuAdmin";
import OrdersAdmin from "../components/admin/OrdersAdmin";

const TABS = [
  { id: "users", label: "Users", Component: UsersAdmin },
  { id: "orders", label: "Orders", Component: OrdersAdmin },
  { id: "coupons", label: "Coupons", Component: CouponsAdmin },
  { id: "sales", label: "Sales", Component: SalesAdmin },
  { id: "menu", label: "Menu", Component: MenuAdmin },
];

export default function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const active = TABS.find((t) => t.id === searchParams.get("tab")) || TABS[0];
  const { Component } = active;

  return (
    <section>
      <h1>Admin</h1>

      <div className="tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === active.id}
            className={tab.id === active.id ? "tab tab-active" : "tab"}
            onClick={() => setSearchParams({ tab: tab.id }, { replace: true })}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Component />
    </section>
  );
}
