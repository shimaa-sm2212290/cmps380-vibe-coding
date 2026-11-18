from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..ids import IdPath
from ..deps import require_admin
from ..models import Coupon, User
from ..schemas import CouponCreate, CouponOut, CouponUpdate

# Admin-only: customers just type a code when ordering
router = APIRouter(prefix="/coupons", tags=["coupons"])


@router.post("", response_model=CouponOut, status_code=status.HTTP_201_CREATED)
def create_coupon(
    data: CouponCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    if db.scalar(select(Coupon).where(Coupon.code == data.code)):
        raise HTTPException(status.HTTP_409_CONFLICT, "A coupon with this code already exists")
    coupon = Coupon(**data.model_dump())
    db.add(coupon)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "A coupon with this code already exists")
    db.refresh(coupon)
    return coupon


@router.get("", response_model=list[CouponOut])
def list_coupons(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return db.scalars(select(Coupon).order_by(Coupon.id.desc())).all()


@router.get("/{coupon_id}", response_model=CouponOut)
def get_coupon(
    coupon_id: IdPath,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Coupon not found")
    return coupon


@router.patch("/{coupon_id}", response_model=CouponOut)
def update_coupon(
    coupon_id: IdPath,
    data: CouponUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Change the percentage, expiry or usage limit, or switch it off with {"active": false}."""
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Coupon not found")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(coupon, field, value)
    db.commit()
    db.refresh(coupon)
    return coupon


@router.delete("/{coupon_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_coupon(
    coupon_id: IdPath,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Orders keep the code they were placed with, so deleting is safe."""
    coupon = db.get(Coupon, coupon_id)
    if coupon is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Coupon not found")
    db.delete(coupon)
    db.commit()
