from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from .. import config
from ..database import get_db
from ..ids import IdPath
from ..deps import get_current_user
from ..models import CartItem, MenuItem, User
from ..pricing import ZERO, calculate_discount, get_valid_coupon
from ..schemas import (
    CartItemCreate,
    CartItemOut,
    CartItemUpdate,
    CartMenuItemOut,
    CartOut,
)

router = APIRouter(prefix="/cart", tags=["cart"])


# ---------- helpers ----------
def _build_cart(db: Session, user: User, coupon_code: str | None = None) -> CartOut:
    rows = db.scalars(
        select(CartItem)
        .where(CartItem.user_id == user.id)
        .options(joinedload(CartItem.menu_item))
        .order_by(CartItem.id)
    ).all()

    items: list[CartItemOut] = []
    subtotal = ZERO
    item_count = 0
    for row in rows:
        unit_price = row.menu_item.price  # always the CURRENT menu price
        line_total = unit_price * row.quantity
        subtotal += line_total
        item_count += row.quantity
        items.append(
            CartItemOut(
                id=row.id,
                menu_item=CartMenuItemOut.model_validate(row.menu_item),
                quantity=row.quantity,
                customization_notes=row.customization_notes,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    coupon = get_valid_coupon(db, coupon_code) if coupon_code and coupon_code.strip() else None
    discount = calculate_discount(subtotal, coupon.percent_off) if coupon else ZERO

    return CartOut(
        items=items,
        item_count=item_count,
        subtotal=subtotal,
        coupon_code=coupon.code if coupon else None,
        discount_amount=discount,
        total=subtotal - discount,
    )


def _get_own_cart_item(db: Session, user: User, cart_item_id: int) -> CartItem:
    # Someone else's cart line is reported as "not found", never as "forbidden"
    row = db.scalar(
        select(CartItem).where(CartItem.id == cart_item_id, CartItem.user_id == user.id)
    )
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cart item not found")
    return row


# ---------- endpoints ----------
@router.get("", response_model=CartOut)
def view_cart(
    coupon_code: str | None = Query(
        default=None, max_length=50, description="Optional: preview the cart with this coupon applied"
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _build_cart(db, current_user, coupon_code)


@router.post("/items", response_model=CartOut, status_code=status.HTTP_201_CREATED)
def add_to_cart(
    data: CartItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    menu_item = db.get(MenuItem, data.menu_item_id)
    if menu_item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Menu item not found")
    if not menu_item.available:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"'{menu_item.name}' is currently unavailable"
        )

    # Same item with the same notes -> increase the quantity of the existing line
    existing = db.scalar(
        select(CartItem).where(
            CartItem.user_id == current_user.id,
            CartItem.menu_item_id == menu_item.id,
            CartItem.customization_notes == data.customization_notes,
        )
    )
    if existing is not None:
        new_quantity = existing.quantity + data.quantity
        if new_quantity > config.MAX_ITEM_QUANTITY:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"You can order at most {config.MAX_ITEM_QUANTITY} of the same item",
            )
        existing.quantity = new_quantity
    else:
        db.add(
            CartItem(
                user_id=current_user.id,
                menu_item_id=menu_item.id,
                quantity=data.quantity,
                customization_notes=data.customization_notes,
            )
        )
    db.commit()
    return _build_cart(db, current_user)


@router.patch("/items/{cart_item_id}", response_model=CartOut)
def update_cart_item(
    cart_item_id: IdPath,
    data: CartItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = _get_own_cart_item(db, current_user, cart_item_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(row, field, value)
    db.commit()
    return _build_cart(db, current_user)


@router.delete("/items/{cart_item_id}", response_model=CartOut)
def remove_cart_item(
    cart_item_id: IdPath,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = _get_own_cart_item(db, current_user, cart_item_id)
    db.delete(row)
    db.commit()
    return _build_cart(db, current_user)


@router.delete("", response_model=CartOut)
def clear_cart(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.execute(delete(CartItem).where(CartItem.user_id == current_user.id))
    db.commit()
    return _build_cart(db, current_user)
