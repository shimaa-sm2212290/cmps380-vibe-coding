"""Small upgrades for databases made by older versions of the code.

1. Old menu categories ("food" / "drink") are moved to the six current ones.
2. The orders table gets the delivery_address, contact_phone and payment_method columns.
3. The users table gets the phone and location columns.
4. The users table gets the token_version column (logout invalidates tokens).

Old databases stored every menu item as "food" or "drink". The current code
only knows main_dish, side_dish, dessert, soft_drink, hot_drink and cold_drink,
so old rows are moved over here. It runs by itself when the server starts and
from `python upgrade_db.py`. It is safe to run again: it only touches rows that
still have an old category.
"""
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

# The demo menu from seed.py, sorted into the six categories
DEMO_ITEM_CATEGORY = {
    "Garlic Bread": "side_dish",
    "Crispy Calamari": "side_dish",
    "French Fries": "side_dish",
    "Margherita Pizza": "main_dish",
    "Pepperoni Pizza": "main_dish",
    "Classic Cheeseburger": "main_dish",
    "Grilled Chicken Sandwich": "main_dish",
    "Spaghetti Carbonara": "main_dish",
    "Grilled Salmon": "main_dish",
    "Caesar Salad": "main_dish",
    "Chocolate Brownie": "dessert",
    "Tiramisu": "dessert",
    "Espresso": "hot_drink",
    "Cappuccino": "hot_drink",
    "Hot Chocolate": "hot_drink",
    "Iced Latte": "cold_drink",
    "Fresh Lemonade": "cold_drink",
    "Orange Juice": "cold_drink",
    "Cola": "soft_drink",
    "Sparkling Water": "soft_drink",
}

# Items that are not in the demo menu get a default for their old category.
# An admin can change them afterwards (PATCH /menu/{id}).
DEFAULT_FOR_OLD = {"food": "main_dish", "drink": "soft_drink"}


def upgrade_menu_categories(engine: Engine) -> list[str]:
    """Re-assign every item that still has the old "food"/"drink" category.

    Returns the names of items that were not in the demo menu and got a default
    category, so the owner can check them.
    """
    if "menu_items" not in inspect(engine).get_table_names():
        return []

    needs_review: list[str] = []
    with engine.begin() as conn:
        # raw SQL: the old values can no longer be read through the Python enum
        rows = conn.execute(
            text("SELECT id, name, category FROM menu_items WHERE category IN ('food', 'drink')")
        ).all()
        for item_id, name, old in rows:
            new = DEMO_ITEM_CATEGORY.get(name)
            if new is None:
                new = DEFAULT_FOR_OLD[old]
                needs_review.append(name)
            conn.execute(
                text("UPDATE menu_items SET category = :new WHERE id = :id"),
                {"new": new, "id": item_id},
            )
    return needs_review


# ---------- adding columns: strict allowlist ----------
# Every column a migration may add, keyed by (table, column, type), mapped to
# the COMPLETE, hand-written SQL statement that adds it. Nothing is ever
# formatted into SQL: a migration looks up its statement here, and anything
# not listed (a typo, an unexpected name or type) is refused before the
# database is touched. To add a new column, add one line here.
ALLOWED_ADD_COLUMN_SQL: dict[tuple[str, str, str], str] = {
    ("orders", "delivery_address", "TEXT"):
        "ALTER TABLE orders ADD COLUMN delivery_address TEXT",
    ("orders", "contact_phone", "VARCHAR(30)"):
        "ALTER TABLE orders ADD COLUMN contact_phone VARCHAR(30)",
    ("orders", "payment_method", "VARCHAR(4)"):
        "ALTER TABLE orders ADD COLUMN payment_method VARCHAR(4)",
    ("users", "phone", "VARCHAR(30)"):
        "ALTER TABLE users ADD COLUMN phone VARCHAR(30)",
    ("users", "location", "VARCHAR(255)"):
        "ALTER TABLE users ADD COLUMN location VARCHAR(255)",
    ("users", "token_version", "INTEGER NOT NULL DEFAULT 0"):
        "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0",
}


class DisallowedMigrationError(RuntimeError):
    """A migration tried to add a column that is not in ALLOWED_ADD_COLUMN_SQL."""


def add_column_sql(table: str, column: str, sql_type: str) -> str:
    """Return the fixed ALTER TABLE statement for this exact column, or raise."""
    key = (table, column, sql_type)
    if not all(isinstance(part, str) for part in key) or key not in ALLOWED_ADD_COLUMN_SQL:
        raise DisallowedMigrationError(
            f"Refusing to add column {column!r} ({sql_type!r}) to table {table!r}: "
            "it is not in ALLOWED_ADD_COLUMN_SQL in app/legacy.py."
        )
    return ALLOWED_ADD_COLUMN_SQL[key]


def _add_missing_columns(engine: Engine, table: str, wanted: dict[str, str]) -> list[str]:
    """Add each column in `wanted` ({name: type}) that `table` doesn't have yet.

    ALL statements are looked up (and so checked) before the first one runs, so
    a bad entry can't leave the table half-upgraded. Returns the added names.
    """
    inspector = inspect(engine)
    if table not in inspector.get_table_names():
        return []
    existing = {c["name"] for c in inspector.get_columns(table)}
    statements = [
        (column, add_column_sql(table, column, sql_type))
        for column, sql_type in wanted.items()
        if column not in existing
    ]
    added = []
    with engine.begin() as conn:
        for column, statement in statements:
            conn.execute(text(statement))
            added.append(column)
    return added


def add_order_delivery_columns(engine: Engine) -> list[str]:
    """Add delivery_address, contact_phone and payment_method to an old orders table.

    Orders that already exist keep empty (null) values for them. Returns the
    names of the columns that were added.
    """
    return _add_missing_columns(engine, "orders", {
        "delivery_address": "TEXT",
        "contact_phone": "VARCHAR(30)",
        "payment_method": "VARCHAR(4)",
    })


def add_user_profile_columns(engine: Engine) -> list[str]:
    """Add the optional phone and location columns to an old users table.

    Existing users keep empty (null) values. Returns the columns that were added.
    """
    return _add_missing_columns(engine, "users", {
        "phone": "VARCHAR(30)",
        "location": "VARCHAR(255)",
    })


def add_user_token_version_column(engine: Engine) -> bool:
    """Add the token_version column (used to invalidate tokens on logout).

    Existing users start at 0. Tokens issued before this column existed have no
    "ver" claim and are rejected, so everyone has to log in once more.
    Returns True if the column was added.
    """
    return bool(_add_missing_columns(engine, "users", {
        "token_version": "INTEGER NOT NULL DEFAULT 0",
    }))
