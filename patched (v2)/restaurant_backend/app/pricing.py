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


# One message for EVERY reason a coupon can't be used (unknown code, switched
# off, expired, used up). Different messages would let anyone find out which
# codes exist just by trying them, e.g. "has expired" proves the code is real.
INVALID_COUPON_MESSAGE = "Invalid or unavailable coupon code"


def invalid_coupon_error() -> HTTPException:
    return HTTPException(status.HTTP_400_BAD_REQUEST, INVALID_COUPON_MESSAGE)


def get_valid_coupon(db: Session, code: str) -> Coupon:
    """Return the usable coupon for `code`, or raise a 400 with the generic message.

    The real reason is deliberately not given to the client (see above). Admins
    can still see a coupon's state through GET /coupons.
    """
    normalized = code.strip().upper()
    coupon = db.scalar(select(Coupon).where(Coupon.code == normalized))

    usable = (
        coupon is not None
        and coupon.active
        and (coupon.expires_at is None or as_utc(coupon.expires_at) > datetime.now(timezone.utc))
        and (coupon.max_uses is None or coupon.times_used < coupon.max_uses)
    )
    if not usable:
        raise invalid_coupon_error()
    return coupon
