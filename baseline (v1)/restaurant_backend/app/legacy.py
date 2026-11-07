"""Upgrade old menu categories ("food" / "drink") to the six current ones.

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
