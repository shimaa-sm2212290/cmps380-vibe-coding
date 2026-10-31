"""Upgrade an existing restaurant.db to the latest version of the code.

Run this ONCE after updating the code if you already have a restaurant.db:

    python upgrade_db.py

It is safe to run again at any time; it only changes what is out of date:

* users get an `is_active` column (needed to disable accounts). Existing
  users stay active; nothing is lost.
* The orders tables gained new columns in the cart update. If your database
  still has the old (always empty) orders tables they are rebuilt. If they
  contain orders in the old format the script stops without changing anything.
"""
import sys

from sqlalchemy import inspect, text

from app import models
from app.database import Base, engine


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
        with engine.connect() as conn:
            rows = sum(
                conn.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar() or 0
                for t in ("orders", "order_items")
                if t in tables
            )
        if rows:
            sys.exit(
                "Found existing orders in the old format; nothing was changed. "
                "Back up restaurant.db and migrate it manually (e.g. with Alembic)."
            )
        models.OrderItem.__table__.drop(engine, checkfirst=True)
        models.Order.__table__.drop(engine, checkfirst=True)
        print("Rebuilt the (empty) orders tables with the new columns.")

    Base.metadata.create_all(bind=engine)  # also creates any missing tables
    print("Database is up to date.")


if __name__ == "__main__":
    main()
