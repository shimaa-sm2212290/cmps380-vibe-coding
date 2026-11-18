from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from ..database import get_db
from ..ids import IdPath, OffsetQuery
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
    offset: OffsetQuery = 0,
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
    order_id: IdPath,
    db: Session = Depends(get_db),
    _staff: User = Depends(require_staff),
):
    return _get_order_or_404(db, order_id)


@router.patch("/{order_id}/status", response_model=StaffOrderOut)
def update_order_status(
    order_id: IdPath,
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

    # Only change orders that are not cancelled at this very moment, so a customer
    # cancelling at the same time can never be overwritten by a late status change.
    changed = db.execute(
        update(Order)
        .where(Order.id == order.id, Order.status != OrderStatus.cancelled)
        .values(status=OrderStatus(data.status))
        .execution_options(synchronize_session=False)
    )
    if changed.rowcount == 0:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "This order was cancelled and can't be changed"
        )
    db.commit()
    return _get_order_or_404(db, order_id)
