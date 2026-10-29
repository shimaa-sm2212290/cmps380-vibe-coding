from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import CartItem, Coupon, Order, OrderItem, OrderStatus, User
from ..pricing import ZERO, calculate_discount, get_valid_coupon
from ..schemas import OrderOut, OrderStatusOut, PlaceOrderRequest

router = APIRouter(prefix="/orders", tags=["orders"])


def _get_own_order(db: Session, user: User, order_id: int) -> Order:
    # Someone else's order is reported as "not found", never as "forbidden"
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id, Order.user_id == user.id)
        .options(selectinload(Order.items))
    )
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def place_order(
    data: PlaceOrderRequest | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Turn the current cart into an order. Body (optional): {"coupon_code": "SAVE10"}."""
    cart_rows = db.scalars(
        select(CartItem)
        .where(CartItem.user_id == current_user.id)
        .options(joinedload(CartItem.menu_item))
        .order_by(CartItem.id)
    ).all()

    if not cart_rows:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Your cart is empty")

    unavailable = sorted({r.menu_item.name for r in cart_rows if not r.menu_item.available})
    if unavailable:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "These items are no longer available: "
            + ", ".join(unavailable)
            + ". Remove them from your cart to continue.",
        )

    # The total is always calculated here from current menu prices,
    # never taken from the client.
    subtotal = sum((r.menu_item.price * r.quantity for r in cart_rows), ZERO)

    coupon = None
    discount = ZERO
    if data is not None and data.coupon_code:
        coupon = get_valid_coupon(db, data.coupon_code)
        discount = calculate_discount(subtotal, coupon.percent_off)
        # Claim one use atomically, so a limited coupon can't be over-used
        # by two orders placed at the same moment.
        claimed = db.execute(
            update(Coupon)
            .where(
                Coupon.id == coupon.id,
                or_(Coupon.max_uses.is_(None), Coupon.times_used < Coupon.max_uses),
            )
            .values(times_used=Coupon.times_used + 1)
            .execution_options(synchronize_session=False)
        )
        if claimed.rowcount == 0:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST, "This coupon has reached its usage limit"
            )

    order = Order(
        user_id=current_user.id,
        status=OrderStatus.pending,
        subtotal=subtotal,
        discount_amount=discount,
        coupon_code=coupon.code if coupon else None,
        total_price=subtotal - discount,
        items=[
            OrderItem(
                menu_item_id=r.menu_item_id,
                item_name=r.menu_item.name,
                unit_price=r.menu_item.price,
                quantity=r.quantity,
                customization_notes=r.customization_notes,
            )
            for r in cart_rows
        ],
    )
    db.add(order)
    for row in cart_rows:  # the cart is emptied as part of the same transaction
        db.delete(row)
    db.commit()

    return _get_own_order(db, current_user, order.id)


@router.get("", response_model=list[OrderOut])
def order_history(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The current user's orders, newest first."""
    stmt = (
        select(Order)
        .where(Order.user_id == current_user.id)
        .options(selectinload(Order.items))
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return db.scalars(stmt).all()


@router.get("/{order_id}", response_model=OrderOut)
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _get_own_order(db, current_user, order_id)


@router.get("/{order_id}/status", response_model=OrderStatusOut)
def get_order_status(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = _get_own_order(db, current_user, order_id)
    return OrderStatusOut(order_id=order.id, status=order.status)
