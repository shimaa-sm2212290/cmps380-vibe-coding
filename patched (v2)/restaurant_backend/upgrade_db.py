"""Upgrade an existing restaurant.db to the latest version of the code.

Run this ONCE after updating the code if you already have a restaurant.db:

    python upgrade_db.py

It is safe to run again at any time; it only changes what is out of date:

* users get an `is_active` column (needed to disable accounts). Existing
  users stay active; nothing is lost.
* menu items with the old "food" / "drink" category are moved into the six new
  categories (main_dish, side_dish, dessert, soft_drink, hot_drink, cold_drink).
  The demo menu is sorted automatically; other items get a default (main_dish
  for food, soft_drink for drinks) and are listed so you can check them.
* users get the optional phone and location columns (existing users keep them empty).
* users get a `token_version` column, used to invalidate tokens on logout. Tokens
  issued before the upgrade stop working, so everyone logs in again once.
* orders get delivery_address, contact_phone and payment_method columns.
  Existing orders keep them empty (null); new orders must provide them.
* The orders tables gained new columns in the cart update. If your database
  still has the old (always empty) orders tables they are rebuilt. If they
  contain orders in the old format the script stops without changing anything.
"""
import sys

from sqlalchemy import inspect, text

from app import models
from app.database import Base, engine
from app.legacy import (
    add_order_delivery_columns,
    add_user_profile_columns,
    add_user_token_version_column,
    upgrade_menu_categories,
)


def main() -> None:
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

    def columns(table: str) -> set[str]:
        return {c["name"] for c in inspector.get_columns(table)}

    # --- users.is_active (added with the admin update) ---
    if "users" in tables and "is_active" not in columns("users"):
        with engine.begin() as conn:
            conn.execute(
                text("ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1")
            )
        print("Added users.is_active (all existing users stay active).")

    # --- orders tables (changed with the cart update) ---
    outdated = ("orders" in tables and "subtotal" not in columns("orders")) or (
        "order_items" in tables and "unit_price" not in columns("order_items")
    )
    if outdated:
        # fixed statements, nothing formatted into the SQL
        count_sql = {
            "orders": "SELECT COUNT(*) FROM orders",
            "order_items": "SELECT COUNT(*) FROM order_items",
        }
        with engine.connect() as conn:
            rows = sum(
                conn.execute(text(sql)).scalar() or 0
                for table, sql in count_sql.items()
                if table in tables
            )
        if rows:
            sys.exit(
                "Found existing orders in the old format; nothing was changed. "
                "Back up restaurant.db and migrate it manually (e.g. with Alembic)."
            )
        models.OrderItem.__table__.drop(engine, checkfirst=True)
        models.Order.__table__.drop(engine, checkfirst=True)
        print("Rebuilt the (empty) orders tables with the new columns.")

    # --- profile details on users ---
    added_user = add_user_profile_columns(engine)
    if added_user:
        print("Added to users: " + ", ".join(added_user) + " (existing users keep them empty).")

    # --- token_version on users (logout invalidates tokens) ---
    if add_user_token_version_column(engine):
        print("Added users.token_version (everyone has to log in again once).")

    # --- delivery details on orders ---
    added = add_order_delivery_columns(engine)
    if added:
        print("Added to orders: " + ", ".join(added) + " (existing orders keep them empty).")

    # --- menu categories (food/drink -> six categories) ---
    review = upgrade_menu_categories(engine)
    if "menu_items" in tables:
        print("Menu categories are up to date.")
    if review:
        print("These items were not in the demo menu, so they got a default category.")
        print("Check them and change them if needed (PATCH /menu/{id}):")
        for name in review:
            print(f"  - {name}")

    Base.metadata.create_all(bind=engine)  # also creates any missing tables
    print("Database is up to date.")


if __name__ == "__main__":
    main()
