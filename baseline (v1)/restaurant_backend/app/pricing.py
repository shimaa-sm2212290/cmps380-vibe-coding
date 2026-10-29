from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Coupon, as_utc

ZERO = Decimal("0.00")
CENT = Decimal("0.01")


def calculate_discount(subtotal: Decimal, percent_off: int) -> Decimal:
    """Percentage discount, rounded to the nearest cent (half up)."""
    return (subtotal * percent_off / 100).quantize(CENT, rounding=ROUND_HALF_UP)


def get_valid_coupon(db: Session, code: str) -> Coupon:
    """Return the coupon for `code`, or raise a 400 explaining why it can't be used."""
    normalized = code.strip().upper()
    coupon = db.scalar(select(Coupon).where(Coupon.code == normalized))

    problem = None
    if coupon is None:
        problem = "Invalid coupon code"
    elif not coupon.active:
        problem = "This coupon is no longer active"
    elif coupon.expires_at is not None and as_utc(coupon.expires_at) <= datetime.now(timezone.utc):
        problem = "This coupon has expired"
    elif coupon.max_uses is not None and coupon.times_used >= coupon.max_uses:
        problem = "This coupon has reached its usage limit"

    if problem:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, problem)
    return coupon
