import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from .. import config
from ..database import get_db
from ..ids import IdPath, OffsetQuery
from ..deps import require_admin
from ..models import MenuCategory, MenuItem, OrderItem, Review, User
from ..schemas import (
    MenuItemCreate,
    MenuItemDetailOut,
    MenuItemListOut,
    MenuItemOut,
    MenuItemUpdate,
    ReviewOut,
)

router = APIRouter(prefix="/menu", tags=["menu"])

IMAGE_URL_PREFIX = "/uploads/menu/"
MENU_IMAGE_DIR = config.UPLOAD_DIR / "menu"


# ---------- helpers ----------
def _get_item_or_404(db: Session, item_id: int) -> MenuItem:
    item = db.get(MenuItem, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Menu item not found")
    return item


def _detect_image_extension(data: bytes) -> str | None:
    """Identify the real image type from the file's first bytes."""
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def _delete_image_file(image_url: str | None) -> None:
    if image_url and image_url.startswith(IMAGE_URL_PREFIX):
        # Path(...).name keeps only the file name, so it can't escape the folder
        (MENU_IMAGE_DIR / Path(image_url).name).unlink(missing_ok=True)


# ---------- public endpoints ----------
def _round_rating(average) -> float | None:
    return round(float(average), 2) if average is not None else None


@router.get("", response_model=list[MenuItemListOut])
def list_menu_items(
    category: MenuCategory | None = Query(default=None, description="main_dish, side_dish, dessert, soft_drink, hot_drink or cold_drink"),
    search: str | None = Query(default=None, max_length=100, description="Search in item name"),
    available: bool | None = Query(default=None, description="Only available / unavailable items"),
    limit: int = Query(default=100, ge=1, le=200),
    offset: OffsetQuery = 0,
    db: Session = Depends(get_db),
):
    # Average rating and number of reviews per item, joined onto the menu
    ratings = (
        select(
            Review.menu_item_id.label("item_id"),
            func.avg(Review.rating).label("avg_rating"),
            func.count(Review.id).label("review_count"),
        )
        .group_by(Review.menu_item_id)
        .subquery()
    )
    stmt = select(MenuItem, ratings.c.avg_rating, ratings.c.review_count).outerjoin(
        ratings, ratings.c.item_id == MenuItem.id
    )

    if category is not None:
        stmt = stmt.where(MenuItem.category == category)
    if available is not None:
        stmt = stmt.where(MenuItem.available == available)
    if search and search.strip():
        # escape LIKE wildcards so "100%" or "a_b" are searched literally
        term = (
            search.strip()
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )
        stmt = stmt.where(MenuItem.name.ilike(f"%{term}%", escape="\\"))

    stmt = stmt.order_by(MenuItem.category, MenuItem.name).limit(limit).offset(offset)
    return [
        MenuItemListOut(
            id=item.id,
            name=item.name,
            description=item.description,
            category=item.category,
            price=item.price,
            image=item.image,
            available=item.available,
            average_rating=_round_rating(average),
            review_count=count or 0,
        )
        for item, average, count in db.execute(stmt).all()
    ]


@router.get("/{item_id}", response_model=MenuItemDetailOut)
def get_menu_item(item_id: IdPath, db: Session = Depends(get_db)):
    """Item details with its rating summary and the newest reviews.

    All reviews (paged) are available at GET /menu/{item_id}/reviews.
    """
    item = _get_item_or_404(db, item_id)

    average, count = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.menu_item_id == item.id
        )
    ).one()
    newest_reviews = db.scalars(
        select(Review)
        .where(Review.menu_item_id == item.id)
        .options(joinedload(Review.user))
        .order_by(Review.created_at.desc(), Review.id.desc())
        .limit(config.DETAIL_REVIEW_LIMIT)
    ).all()

    return MenuItemDetailOut(
        id=item.id,
        name=item.name,
        description=item.description,
        category=item.category,
        price=item.price,
        image=item.image,
        available=item.available,
        average_rating=_round_rating(average),
        review_count=count,
        reviews=[ReviewOut.model_validate(r) for r in newest_reviews],
    )


# ---------- admin endpoints ----------
@router.post("", response_model=MenuItemOut, status_code=status.HTTP_201_CREATED)
def create_menu_item(
    data: MenuItemCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    item = MenuItem(**data.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/{item_id}", response_model=MenuItemOut)
def update_menu_item(
    item_id: IdPath,
    data: MenuItemUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Edit any fields, including `price` and `available`."""
    item = _get_item_or_404(db, item_id)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_menu_item(
    item_id: IdPath,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    item = _get_item_or_404(db, item_id)

    # Keep order history intact: items that were ordered can't be deleted.
    already_ordered = db.scalar(
        select(OrderItem.id).where(OrderItem.menu_item_id == item.id).limit(1)
    )
    if already_ordered is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This item appears in existing orders and can't be deleted. "
            "Set it as unavailable instead.",
        )

    image_url = item.image
    db.delete(item)
    db.commit()
    _delete_image_file(image_url)


@router.post("/{item_id}/image", response_model=MenuItemOut)
def upload_menu_item_image(
    item_id: IdPath,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Upload (or replace) the picture of a menu item. JPEG, PNG or WebP, max 5 MB."""
    item = _get_item_or_404(db, item_id)

    data = file.file.read(config.MAX_IMAGE_BYTES + 1)
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The uploaded file is empty")
    if len(data) > config.MAX_IMAGE_BYTES:
        raise HTTPException(
            413, f"Image is too large (max {config.MAX_IMAGE_BYTES // (1024 * 1024)} MB)"
        )
    extension = _detect_image_extension(data)
    if extension is None:
        raise HTTPException(415, "Unsupported file type. Upload a JPEG, PNG or WebP image")

    MENU_IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{item.id}-{uuid.uuid4().hex}{extension}"  # new name for every upload
    path = MENU_IMAGE_DIR / filename
    path.write_bytes(data)

    old_image = item.image
    item.image = IMAGE_URL_PREFIX + filename
    try:
        db.commit()
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise

    _delete_image_file(old_image)  # remove the replaced picture from disk
    db.refresh(item)
    return item


@router.delete("/{item_id}/image", response_model=MenuItemOut)
def remove_menu_item_image(
    item_id: IdPath,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    item = _get_item_or_404(db, item_id)
    old_image = item.image
    item.image = None
    db.commit()
    _delete_image_file(old_image)
    db.refresh(item)
    return item
