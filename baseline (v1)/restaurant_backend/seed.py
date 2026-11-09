"""Fill the database with demo data: users, menu, coupons and sample orders.

Usage (from the project folder, with the virtual environment active):

    python seed.py

It is safe to run more than once:
* users, menu items and coupons are only created if they don't exist yet
  (existing menu items and coupons are left exactly as they are);
* the four demo accounts are always set back to the passwords listed below;
* sample orders are only created if the demo customers have no orders yet.

To start over completely, stop the server, delete restaurant.db and run this again.
If your restaurant.db comes from an older version of the code, run
`python upgrade_db.py` first.
"""
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app import models  # noqa: F401  (registers the tables)
from app.database import Base, SessionLocal, engine
from app.models import (
    Coupon, MenuCategory, MenuItem, Order, OrderItem, OrderStatus, PaymentMethod, User,
    UserRole,
)
from app.pricing import ZERO, calculate_discount
from app.security import hash_password

MAIN, SIDE, DESSERT = MenuCategory.main_dish, MenuCategory.side_dish, MenuCategory.dessert
SOFT, HOT, COLD = MenuCategory.soft_drink, MenuCategory.hot_drink, MenuCategory.cold_drink

# ---------------------------------------------------------------- demo accounts
# (email, name, password, role)
USERS = [
    ("demo.admin@example.com", "Demo Admin", "AdminPass123!", UserRole.admin),
    ("demo.staff@example.com", "Sam Cook", "StaffPass123!", UserRole.staff),
    ("demo.ann@example.com", "Ann Lee", "AnnPass123!", UserRole.customer),
    ("demo.ben@example.com", "Ben Carter", "BenPass123!", UserRole.customer),
]

# ---------------------------------------------------------------- menu
# (name, description, category, price, available)
MENU = [
    # side dishes
    ("Garlic Bread", "Toasted ciabatta with garlic butter and parsley.", SIDE, "3.50", True),
    ("Crispy Calamari", "Lightly fried squid rings with lemon aioli.", SIDE, "7.50", True),
    ("French Fries", "Skin-on fries with sea salt.", SIDE, "3.50", True),
    # main dishes: pizza
    ("Margherita Pizza", "Tomato, mozzarella and fresh basil.", MAIN, "9.99", True),
    ("Pepperoni Pizza", "Tomato, mozzarella and spicy pepperoni.", MAIN, "11.50", True),
    # main dishes
    ("Classic Cheeseburger", "Beef patty, cheddar, pickles and house sauce in a brioche bun.", MAIN, "10.50", True),
    ("Grilled Chicken Sandwich", "Marinated chicken breast, lettuce and mayo on toasted bread.", MAIN, "9.50", True),
    ("Spaghetti Carbonara", "Spaghetti with egg, pecorino, black pepper and crispy guanciale.", MAIN, "12.00", True),
    ("Grilled Salmon", "Atlantic salmon fillet with lemon butter and seasonal vegetables.", MAIN, "16.50", False),  # sold out
    ("Caesar Salad", "Romaine, parmesan, croutons and Caesar dressing.", MAIN, "8.50", True),
    # desserts
    ("Chocolate Brownie", "Warm chocolate brownie with vanilla ice cream.", DESSERT, "5.50", True),
    ("Tiramisu", "Espresso-soaked sponge with mascarpone cream.", DESSERT, "6.50", True),
    # hot drinks
    ("Espresso", "Single shot of our house blend.", HOT, "2.50", True),
    ("Cappuccino", "Espresso with steamed milk and foam.", HOT, "3.50", True),
    ("Hot Chocolate", "Rich dark chocolate with steamed milk.", HOT, "3.75", True),
    # cold drinks and soft drinks
    ("Iced Latte", "Espresso over ice with cold milk.", COLD, "4.00", True),
    ("Fresh Lemonade", "Squeezed lemons, mint and a little sugar.", COLD, "3.50", True),
    ("Orange Juice", "Freshly squeezed orange juice.", COLD, "3.75", True),
    ("Cola", "Classic cola, 330 ml.", SOFT, "2.50", True),
    ("Sparkling Water", "Chilled sparkling mineral water, 500 ml.", SOFT, "2.00", True),
]

# ---------------------------------------------------------------- coupons
NOW = datetime.now(timezone.utc)
# (code, percent_off, active, expires_at, max_uses)
COUPONS = [
    ("WELCOME10", 10, True, None, None),                         # always works
    ("SAVE20", 20, True, NOW + timedelta(days=90), 100),         # works for 90 days, 100 uses
    ("ONCE50", 50, True, None, 1),                               # can be used a single time
    ("EXPIRED15", 15, True, NOW - timedelta(days=1), None),      # to test the "expired" message
    ("PAUSED30", 30, False, None, None),                         # to test the "not active" message
]

# ---------------------------------------------------------------- sample orders (oldest first)
# (customer email, minutes ago, status, coupon code, [(item name, quantity, notes), ...])
DAY = 24 * 60
# delivery details of the two demo customers (address, phone)
DELIVERY = {
    "demo.ann@example.com": ("12 Palm Street, Apartment 4, West Bay, Doha", "+974 5551 0001"),
    "demo.ben@example.com": ("7 Garden Road, Villa 21, Al Sadd, Doha", "+974 5551 0002"),
}

ORDERS = [
    ("demo.ben@example.com", 5 * DAY + 90, OrderStatus.completed, None,
     [("Classic Cheeseburger", 1, "no pickles"), ("French Fries", 1, None), ("Cola", 1, None)]),
    ("demo.ann@example.com", 3 * DAY + 200, OrderStatus.completed, "WELCOME10",
     [("Margherita Pizza", 1, None), ("Garlic Bread", 1, None), ("Cola", 2, "no ice")]),
    ("demo.ben@example.com", 3 * DAY + 30, OrderStatus.completed, None,
     [("Spaghetti Carbonara", 2, None), ("Tiramisu", 2, None), ("Sparkling Water", 2, None)]),
    ("demo.ann@example.com", 2 * DAY + 60, OrderStatus.completed, None,
     [("Caesar Salad", 1, "dressing on the side"), ("Fresh Lemonade", 1, None)]),
    ("demo.ben@example.com", DAY + 240, OrderStatus.cancelled, None,
     [("Pepperoni Pizza", 1, "extra spicy")]),
    ("demo.ann@example.com", DAY + 45, OrderStatus.completed, "SAVE20",
     [("Crispy Calamari", 1, None), ("Grilled Chicken Sandwich", 2, "no mayo"),
      ("Iced Latte", 2, None), ("Chocolate Brownie", 1, None)]),
    ("demo.ben@example.com", 25, OrderStatus.preparing, None,
     [("Classic Cheeseburger", 1, "no onions"), ("Classic Cheeseburger", 1, None),
      ("Orange Juice", 1, None)]),
    ("demo.ann@example.com", 12, OrderStatus.ready, None,
     [("Pepperoni Pizza", 1, None), ("Cappuccino", 2, "extra hot")]),
    ("demo.ann@example.com", 3, OrderStatus.pending, None,
     [("Margherita Pizza", 2, "well done"), ("Hot Chocolate", 1, None)]),
]


def seed_users(db) -> dict[str, User]:
    users = {}
    for email, name, password, role in USERS:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(name=name, email=email, password_hash=hash_password(password), role=role)
            db.add(user)
            print(f"  user    created  {email} ({role.value})")
        else:  # make sure the documented login always works
            user.name, user.role, user.is_active = name, role, True
            user.password_hash = hash_password(password)
            print(f"  user    reset    {email} ({role.value})")
        users[email] = user
    db.flush()
    return users


def seed_menu(db) -> dict[str, MenuItem]:
    items, created = {}, 0
    for name, description, category, price, available in MENU:
        item = db.scalar(select(MenuItem).where(MenuItem.name == name))
        if item is None:
            item = MenuItem(
                name=name, description=description, category=category,
                price=Decimal(price), available=available,
            )
            db.add(item)
            created += 1
        items[name] = item
    db.flush()
    print(f"  menu    {created} items created, {len(MENU) - created} already existed")
    return items


def seed_coupons(db) -> dict[str, Coupon]:
    coupons, created = {}, 0
    for code, percent_off, active, expires_at, max_uses in COUPONS:
        coupon = db.scalar(select(Coupon).where(Coupon.code == code))
        if coupon is None:
            coupon = Coupon(
                code=code, percent_off=percent_off, active=active,
                expires_at=expires_at, max_uses=max_uses, times_used=0,
            )
            db.add(coupon)
            created += 1
        coupons[code] = coupon
    db.flush()
    print(f"  coupons {created} created, {len(COUPONS) - created} already existed")
    return coupons


def seed_orders(db, users, menu, coupons) -> None:
    customer_ids = [users[e].id for e in ("demo.ann@example.com", "demo.ben@example.com")]
    if db.scalar(select(Order.id).where(Order.user_id.in_(customer_ids)).limit(1)) is not None:
        print("  orders  skipped (the demo customers already have orders)")
        return

    created = 0
    for index, (email, minutes_ago, status, coupon_code, lines) in enumerate(ORDERS):
        if any(name not in menu for name, _, _ in lines):
            print(f"  orders  skipped one order of {email}: a menu item is missing")
            continue

        subtotal = sum((menu[n].price * qty for n, qty, _ in lines), ZERO)
        coupon = coupons.get(coupon_code) if coupon_code else None
        discount = calculate_discount(subtotal, coupon.percent_off) if coupon else ZERO

        db.add(Order(
            user_id=users[email].id,
            status=status,
            subtotal=subtotal,
            discount_amount=discount,
            coupon_code=coupon.code if coupon else None,
            total_price=subtotal - discount,
            delivery_address=DELIVERY[email][0],
            contact_phone=DELIVERY[email][1],
            payment_method=PaymentMethod.cash if index % 2 == 0 else PaymentMethod.card,
            created_at=NOW - timedelta(minutes=minutes_ago),
            items=[
                OrderItem(
                    menu_item_id=menu[n].id, item_name=menu[n].name,
                    unit_price=menu[n].price, quantity=qty, customization_notes=notes,
                )
                for n, qty, notes in lines
            ],
        ))
        if coupon:
            coupon.times_used += 1
        created += 1
    print(f"  orders  {created} sample orders created")


def main() -> None:
    Base.metadata.create_all(bind=engine)
    print("Seeding restaurant.db ...")
    with SessionLocal() as db:
        users = seed_users(db)
        menu = seed_menu(db)
        coupons = seed_coupons(db)
        seed_orders(db, users, menu, coupons)
        db.commit()

    print("\nDone. Demo logins:")
    for email, name, password, role in USERS:
        print(f"  {role.value:<9} {email:<26} {password}")
    print("\nCoupon codes: " + ", ".join(c[0] for c in COUPONS))


if __name__ == "__main__":
    main()
