from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .. import config
from ..database import get_db
from ..ids import IdPath, OffsetQuery
from ..deps import get_current_user
from ..models import MenuItem, Order, OrderItem, OrderStatus, Review, User, UserRole, utcnow
from ..schemas import ReviewCreate, ReviewOut, ReviewUpdate

router = APIRouter(tags=["reviews"])


# ---------- helpers ----------
def _load_review(db: Session, review_id: int) -> Review:
    review = db.scalar(
        select(Review).where(Review.id == review_id).options(joinedload(Review.user))
    )
    if review is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Review not found")
    return review


def _has_received_item(db: Session, user: User, item_id: int) -> bool:
    found = db.scalar(
        select(OrderItem.id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(
            Order.user_id == user.id,
            Order.status == OrderStatus.completed,
            OrderItem.menu_item_id == item_id,
        )
        .limit(1)
    )
    return found is not None


# ---------- endpoints ----------
@router.get("/menu/{item_id}/reviews", response_model=list[ReviewOut])
def list_item_reviews(
    item_id: IdPath,
    limit: int = Query(default=20, ge=1, le=100),
    offset: OffsetQuery = 0,
    db: Session = Depends(get_db),
):
    """All reviews of a menu item, newest first (public)."""
    if db.get(MenuItem, item_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Menu item not found")
    stmt = (
        select(Review)
        .where(Review.menu_item_id == item_id)
        .options(joinedload(Review.user))
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return db.scalars(stmt).all()


@router.post(
    "/menu/{item_id}/reviews", response_model=ReviewOut, status_code=status.HTTP_201_CREATED
)
def create_review(
    item_id: IdPath,
    data: ReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Rate a menu item from 1 to 5 stars, with an optional comment. One review per item."""
    if db.get(MenuItem, item_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Menu item not found")

    already = db.scalar(
        select(Review.id).where(
            Review.user_id == current_user.id, Review.menu_item_id == item_id
        )
    )
    if already is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "You have already reviewed this item. Edit your existing review instead.",
        )

    if config.REVIEWS_REQUIRE_PURCHASE and not _has_received_item(db, current_user, item_id):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "You can review an item after you have received it in a completed order.",
        )

    review = Review(
        user_id=current_user.id,
        menu_item_id=item_id,
        rating=data.rating,
        comment=data.comment,
    )
    db.add(review)
    try:
        db.commit()
    except IntegrityError:  # two requests at the same moment
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "You have already reviewed this item.")
    return _load_review(db, review.id)


@router.patch("/reviews/{review_id}", response_model=ReviewOut)
def update_review(
    review_id: IdPath,
    data: ReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Edit your own review's rating and/or comment."""
    review = _load_review(db, review_id)
    if review.user_id != current_user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only edit your own reviews")

    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(review, field, value)
    if changes:
        review.updated_at = utcnow()
    db.commit()
    return _load_review(db, review_id)


@router.delete("/reviews/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(
    review_id: IdPath,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete your own review. Admins can delete any review (moderation)."""
    review = _load_review(db, review_id)
    if review.user_id != current_user.id and current_user.role != UserRole.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only delete your own reviews")
    db.delete(review)
    db.commit()
