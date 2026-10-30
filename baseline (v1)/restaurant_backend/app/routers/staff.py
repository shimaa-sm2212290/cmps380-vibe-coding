from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from ..database import get_db
from ..deps import require_staff
from ..models import Order, OrderStatus, User
from ..schemas import OrderStatusUpdate, StaffOrderOut

# Staff and admins only
router = APIRouter(prefix="/staff/orders", tags=["staff"])


def _get_order_or_404(db: Session, order_id: int) -> Order:
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items), joinedload(Order.user))
    )
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Order not found")
    return order


@router.get("", response_model=list[StaffOrderOut])
def list_orders(
    order_status: OrderStatus | None = Query(
        default=None,
        alias="status",
        description="Only orders with this status, e.g. status=pending for new orders",
    ),
    sort: Literal["newest", "oldest"] = Query(
        default="newest", description="Use 'oldest' for a first-come-first-served queue"
    ),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _staff: User = Depends(require_staff),
):
    """All customers' orders. Use `?status=pending` to see the new ones."""
    stmt = select(Order).options(selectinload(Order.items), joinedload(Order.user))
    if order_status is not None:
        stmt = stmt.where(Order.status == order_status)
    if sort == "oldest":
        stmt = stmt.order_by(Order.created_at.asc(), Order.id.asc())
    else:
        stmt = stmt.order_by(Order.created_at.desc(), Order.id.desc())
    return db.scalars(stmt.limit(limit).offset(offset)).all()


@router.get("/{order_id}", response_model=StaffOrderOut)
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    _staff: User = Depends(require_staff),
):
    return _get_order_or_404(db, order_id)


@router.patch("/{order_id}/status", response_model=StaffOrderOut)
def update_order_status(
    order_id: int,
    data: OrderStatusUpdate,
    db: Session = Depends(get_db),
    _staff: User = Depends(require_staff),
):
    """Set an order to pending, preparing, ready or completed (any of the four)."""
    order = _get_order_or_404(db, order_id)

    if order.status == OrderStatus.cancelled:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This order was cancelled and can't be changed"
        )

    order.status = OrderStatus(data.status)
    db.commit()
    return _get_order_or_404(db, order_id)
