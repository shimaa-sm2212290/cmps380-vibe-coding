"""Upgrade an existing restaurant.db to the cart / orders version.

Run this ONCE after updating the code if you already have a restaurant.db:

    python upgrade_db.py

The orders tables gained new columns. Before this update nothing could create
orders, so those two tables are empty and can safely be rebuilt. Your users,
menu items and admin account are not touched. If the script finds existing
orders it stops without changing anything.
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

    Base.metadata.create_all(bind=engine)  # also creates cart_items and coupons
    print("Database is up to date.")


if __name__ == "__main__":
    main()
