from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, literal_column, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from ..database import get_db
from ..ids import IdPath, OffsetQuery, OptionalIdQuery
from ..deps import require_admin
from ..models import CartItem, Order, OrderStatus, Review, User, UserRole
from ..pricing import CENT
from ..schemas import (
    AdminUserOut,
    AdminUserUpdate,
    DailySalesOut,
    RoleUpdate,
    SalesStatsOut,
    StaffOrderOut,
)

# Admin-only (staff get 403)
router = APIRouter(prefix="/admin", tags=["admin"])

MAX_STATS_DAYS = 366


# ---------- helpers ----------
def _get_user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    return user


def _reject_self(admin: User, user: User, action: str) -> None:
    # Stops an admin from locking themselves (and possibly everyone) out
    if admin.id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"You can't {action} your own account")


def _local_date(utc_offset_minutes: int):
    """SQL expression: the order's calendar day (YYYY-MM-DD) in the chosen UTC offset.

    Orders are stored in UTC. An offset (e.g. 180 for UTC+3) makes "a day" match
    the restaurant's own midnight-to-midnight. The offset is a validated integer,
    so it is safe to write into the SQL text (and that keeps GROUP BY valid).
    """
    return func.date(
        Order.created_at, literal_column(f"'{utc_offset_minutes:+d} minutes'")
    )


# ---------- users ----------
@router.get("/users", response_model=list[AdminUserOut])
def list_users(
    role: UserRole | None = Query(default=None, description="customer, staff or admin"),
    is_active: bool | None = Query(default=None, description="false = disabled accounts"),
    search: str | None = Query(default=None, max_length=100, description="Name or email"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: OffsetQuery = 0,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    stmt = select(User)
    if role is not None:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active == is_active)
    if search and search.strip():
        term = (
            search.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        )
        pattern = f"%{term}%"
        stmt = stmt.where(
            or_(User.name.ilike(pattern, escape="\\"), User.email.ilike(pattern, escape="\\"))
        )
    return db.scalars(stmt.order_by(User.id).limit(limit).offset(offset)).all()


@router.get("/users/{user_id}", response_model=AdminUserOut)
def get_user(
    user_id: IdPath,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return _get_user_or_404(db, user_id)


@router.patch("/users/{user_id}", response_model=AdminUserOut)
def update_user(
    user_id: IdPath,
    data: AdminUserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Edit name or email, or disable/enable the account with `is_active`."""
    user = _get_user_or_404(db, user_id)
    changes = data.model_dump(exclude_unset=True)

    if changes.get("is_active") is False:
        _reject_self(admin, user, "disable")

    if "email" in changes:
        new_email = changes["email"].lower()
        taken = db.scalar(select(User).where(User.email == new_email, User.id != user.id))
        if taken:
            raise HTTPException(status.HTTP_409_CONFLICT, "Email is already in use")
        changes["email"] = new_email

    for field, value in changes.items():
        setattr(user, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already in use")
    db.refresh(user)
    return user


@router.patch("/users/{user_id}/role", response_model=AdminUserOut)
def change_role(
    user_id: IdPath,
    data: RoleUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    _reject_self(admin, user, "change the role of")
    user.role = data.role
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: IdPath,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    _reject_self(admin, user, "delete")

    # Order history and sales figures must stay intact, so accounts that
    # have placed orders can only be disabled.
    has_orders = db.scalar(select(Order.id).where(Order.user_id == user.id).limit(1))
    if has_orders is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This user has placed orders and can't be deleted. Disable the account instead.",
        )

    db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    db.execute(delete(Review).where(Review.user_id == user.id))
    db.delete(user)
    db.commit()


# ---------- orders ----------
@router.get("/orders", response_model=list[StaffOrderOut])
def list_all_orders(
    order_status: OrderStatus | None = Query(default=None, alias="status"),
    user_id: OptionalIdQuery = None,  # only this customer's orders
    date_from: date | None = Query(default=None, description="YYYY-MM-DD, inclusive"),
    date_to: date | None = Query(default=None, description="YYYY-MM-DD, inclusive"),
    utc_offset_minutes: int = Query(
        default=0, ge=-720, le=840, description="Your time zone, e.g. 180 for UTC+3"
    ),
    sort: Literal["newest", "oldest"] = "newest",
    limit: int = Query(default=50, ge=1, le=200),
    offset: OffsetQuery = 0,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    stmt = select(Order).options(selectinload(Order.items), joinedload(Order.user))
    if order_status is not None:
        stmt = stmt.where(Order.status == order_status)
    if user_id is not None:
        stmt = stmt.where(Order.user_id == user_id)
    if date_from is not None or date_to is not None:
        day = _local_date(utc_offset_minutes)
        if date_from is not None:
            stmt = stmt.where(day >= date_from.isoformat())
        if date_to is not None:
            stmt = stmt.where(day <= date_to.isoformat())
    if sort == "oldest":
        stmt = stmt.order_by(Order.created_at.asc(), Order.id.asc())
    else:
        stmt = stmt.order_by(Order.created_at.desc(), Order.id.desc())
    return db.scalars(stmt.limit(limit).offset(offset)).all()


# ---------- statistics ----------
@router.get("/stats/daily", response_model=SalesStatsOut)
def daily_sales(
    date_from: date | None = Query(default=None, description="Default: 29 days before date_to"),
    date_to: date | None = Query(default=None, description="Default: today"),
    utc_offset_minutes: int = Query(
        default=0, ge=-720, le=840, description="Your time zone, e.g. 180 for UTC+3"
    ),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Number of orders and revenue per day. Cancelled orders are not counted.

    Revenue is the amount customers pay (after coupon discounts).
    """
    today = (datetime.now(timezone.utc) + timedelta(minutes=utc_offset_minutes)).date()
    end = date_to or today
    start = date_from or end - timedelta(days=29)
    if start > end:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "date_from must not be after date_to")
    if (end - start).days >= MAX_STATS_DAYS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Choose a range of at most {MAX_STATS_DAYS} days"
        )

    day = _local_date(utc_offset_minutes)
    rows = db.execute(
        select(day.label("day"), func.count(Order.id), func.sum(Order.total_price))
        .where(
            Order.status != OrderStatus.cancelled,
            day >= start.isoformat(),
            day <= end.isoformat(),
        )
        .group_by(day)
    ).all()
    found = {r[0]: (r[1], Decimal(str(r[2] or 0)).quantize(CENT)) for r in rows}

    days: list[DailySalesOut] = []
    total_orders = 0
    total_revenue = Decimal("0.00")
    current = start
    while current <= end:  # include quiet days as zeros so charts have no gaps
        count, revenue = found.get(current.isoformat(), (0, Decimal("0.00")))
        days.append(DailySalesOut(day=current, orders=count, revenue=revenue))
        total_orders += count
        total_revenue += revenue
        current += timedelta(days=1)

    return SalesStatsOut(
        date_from=start,
        date_to=end,
        utc_offset_minutes=utc_offset_minutes,
        total_orders=total_orders,
        total_revenue=total_revenue,
        days=days,
    )
