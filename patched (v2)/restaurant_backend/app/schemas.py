import re
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    computed_field,
    field_validator,
    model_validator,
)

from . import config
from .ids import DB_INT_MAX, DbId
from .models import MenuCategory, OrderStatus, PaymentMethod, UserRole, as_utc
from .urls import absolute_url

# Money is kept as Decimal inside the app but sent to the frontend as a plain
# JSON number (e.g. 9.5). Datetimes are always sent as UTC with a "+00:00" suffix.
Money = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float)]
UTCDateTime = Annotated[
    datetime, PlainSerializer(lambda v: as_utc(v).isoformat(), return_type=str)
]


# ---------- auth / users ----------
def _clean_phone(v: str) -> str:
    """Trim a phone number and check it: 7 to 15 digits, with + ( ) - . and spaces allowed."""
    v = v.strip()
    if not re.fullmatch(r"\+?[0-9 ()\-.]+", v):
        raise ValueError("Phone number can only contain digits, spaces, + ( ) - and .")
    if not 7 <= sum(ch.isdigit() for ch in v) <= 15:
        raise ValueError("Phone number must have 7 to 15 digits")
    return v


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    # Upper bound so nobody can make the server hash megabytes of "password".
    # Generous on purpose: it is far above the 128 allowed when registering.
    password: str = Field(max_length=1024)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: UserRole
    phone: str | None = None  # null = not set
    location: str | None = None


class UserUpdate(BaseModel):
    """Send only what you want to change.

    phone and location: send "" or null to clear them.
    current_password: required when `email` is changed, to confirm it is really
    the account owner (not someone who got hold of a logged-in token). It is
    only checked, never stored.
    """

    name: str | None = Field(default=None, min_length=1, max_length=100)
    email: EmailStr | None = None
    current_password: str | None = Field(default=None, max_length=1024)
    phone: str | None = Field(default=None, max_length=30)
    location: str | None = Field(default=None, max_length=255)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None  # empty = clear
        return _clean_phone(v)

    @field_validator("location")
    @classmethod
    def clean_location(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return v.strip() or None  # empty = clear


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


class MessageResponse(BaseModel):
    message: str


# ---------- menu ----------
def _strip_required_text(v: str | None) -> str | None:
    if v is None:
        return v
    v = v.strip()
    if not v:
        raise ValueError("Name cannot be empty")
    return v


class MenuItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    category: MenuCategory
    price: Decimal = Field(gt=0, max_digits=8, decimal_places=2)
    available: bool = True

    _strip_name = field_validator("name")(_strip_required_text)


class MenuItemUpdate(BaseModel):
    """All fields optional: send only what you want to change."""

    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    category: MenuCategory | None = None
    price: Decimal | None = Field(default=None, gt=0, max_digits=8, decimal_places=2)
    available: bool | None = None

    _strip_name = field_validator("name")(_strip_required_text)

    @model_validator(mode="after")
    def reject_null_for_required_fields(self):
        # description may be set to null (to clear it); the others may not
        for field in ("name", "category", "price", "available"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class MenuItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    category: MenuCategory
    price: Money
    image: str | None  # path on the API, e.g. "/uploads/menu/3-ab12....jpg"; null if no picture
    available: bool

    @computed_field
    @property
    def image_url(self) -> str | None:
        """Full address of the picture: use it directly as <img src="...">."""
        return absolute_url(self.image)


# ---------- cart ----------
def _clean_notes(v: str | None) -> str | None:
    if v is None:
        return None
    v = v.strip()
    return v or None  # blank notes are stored as "no notes"


class CartItemCreate(BaseModel):
    menu_item_id: DbId
    quantity: int = Field(default=1, ge=1, le=config.MAX_ITEM_QUANTITY)
    customization_notes: str | None = Field(default=None, max_length=500)

    _clean_notes = field_validator("customization_notes")(_clean_notes)


class CartItemUpdate(BaseModel):
    """Send only what you want to change. customization_notes: null (or "") clears them."""

    quantity: int | None = Field(default=None, ge=1, le=config.MAX_ITEM_QUANTITY)
    customization_notes: str | None = Field(default=None, max_length=500)

    _clean_notes = field_validator("customization_notes")(_clean_notes)

    @model_validator(mode="after")
    def quantity_cannot_be_null(self):
        if "quantity" in self.model_fields_set and self.quantity is None:
            raise ValueError("quantity cannot be null")
        return self


class CartMenuItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    category: MenuCategory
    price: Money
    image: str | None
    available: bool

    @computed_field
    @property
    def image_url(self) -> str | None:
        return absolute_url(self.image)


class CartItemOut(BaseModel):
    id: int  # the cart line id: use it to change or remove the line
    menu_item: CartMenuItemOut
    quantity: int
    customization_notes: str | None
    unit_price: Money
    line_total: Money


class CartOut(BaseModel):
    items: list[CartItemOut]
    item_count: int  # total quantity of everything in the cart
    subtotal: Money
    coupon_code: str | None  # set only when a valid coupon was applied
    discount_amount: Money
    total: Money


# ---------- coupons ----------
def _coupon_expiry_to_utc(v: datetime | None) -> datetime | None:
    return as_utc(v) if v is not None else None  # naive values are taken as UTC


class CouponCreate(BaseModel):
    code: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_-]+$")
    percent_off: int = Field(ge=1, le=100)
    active: bool = True
    expires_at: datetime | None = None
    max_uses: int | None = Field(default=None, ge=1, le=DB_INT_MAX)

    _to_utc = field_validator("expires_at")(_coupon_expiry_to_utc)

    @field_validator("code")
    @classmethod
    def uppercase_code(cls, v: str) -> str:
        return v.upper()


class CouponUpdate(BaseModel):
    """Send only what you want to change. expires_at / max_uses: null removes the limit."""

    percent_off: int | None = Field(default=None, ge=1, le=100)
    active: bool | None = None
    expires_at: datetime | None = None
    max_uses: int | None = Field(default=None, ge=1, le=DB_INT_MAX)

    _to_utc = field_validator("expires_at")(_coupon_expiry_to_utc)

    @model_validator(mode="after")
    def reject_null_for_required_fields(self):
        for field in ("percent_off", "active"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class CouponOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    percent_off: int
    active: bool
    expires_at: UTCDateTime | None
    max_uses: int | None
    times_used: int


# ---------- orders ----------
class PlaceOrderRequest(BaseModel):
    delivery_address: str = Field(min_length=5, max_length=500)
    contact_phone: str = Field(min_length=7, max_length=30)
    payment_method: PaymentMethod  # "cash" or "card" (only recorded, nothing is charged)
    coupon_code: str | None = Field(default=None, max_length=50)

    @field_validator("delivery_address")
    @classmethod
    def clean_address(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 5:
            raise ValueError("Delivery address must be at least 5 characters")
        return v

    @field_validator("contact_phone")
    @classmethod
    def clean_phone(cls, v: str) -> str:
        # digits with an optional leading + and the usual separators: +974 5551 0001, (555) 123-4567
        return _clean_phone(v)

    @field_validator("coupon_code")
    @classmethod
    def blank_means_no_coupon(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    menu_item_id: int
    item_name: str
    quantity: int
    customization_notes: str | None
    unit_price: Money

    @computed_field
    @property
    def line_total(self) -> float:
        return float(self.unit_price * self.quantity)


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: OrderStatus
    subtotal: Money
    coupon_code: str | None
    discount_amount: Money
    total_price: Money
    delivery_address: str | None  # null only for orders placed before this field existed
    contact_phone: str | None
    payment_method: PaymentMethod | None
    created_at: UTCDateTime
    items: list[OrderItemOut]


class OrderStatusOut(BaseModel):
    order_id: int
    status: OrderStatus


# ---------- staff ----------
class OrderCustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class StaffOrderOut(OrderOut):
    """An order as staff see it: the normal order plus who placed it."""

    customer: OrderCustomerOut = Field(validation_alias="user")


class OrderStatusUpdate(BaseModel):
    # "cancelled" is deliberately not allowed here
    status: Literal["pending", "preparing", "ready", "completed"]


# ---------- admin ----------
class AdminUserOut(UserOut):
    is_active: bool


class AdminUserUpdate(BaseModel):
    """Send only what you want to change. Use is_active=false to disable an account."""

    name: str | None = Field(default=None, min_length=1, max_length=100)
    email: EmailStr | None = None
    is_active: bool | None = None

    _strip_name = field_validator("name")(_strip_required_text)

    @model_validator(mode="after")
    def reject_nulls(self):
        for field in ("name", "email", "is_active"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class RoleUpdate(BaseModel):
    role: UserRole


class DailySalesOut(BaseModel):
    day: date
    orders: int
    revenue: Money


class SalesStatsOut(BaseModel):
    date_from: date
    date_to: date
    utc_offset_minutes: int
    total_orders: int
    total_revenue: Money
    days: list[DailySalesOut]  # every day in the range, with zeros for quiet days


# ---------- reviews ----------
def _public_name(full_name: str) -> str:
    """'Ann Lee-Jones' -> 'Ann L.' so reviews don't expose customers' full names."""
    parts = full_name.split()
    if len(parts) < 2:
        return full_name.strip()
    return f"{parts[0]} {parts[-1][0].upper()}."


class ReviewerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str

    _shorten = field_validator("name")(_public_name)


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5, description="Stars, 1 to 5")
    comment: str | None = Field(default=None, max_length=1000)

    _strip_comment = field_validator("comment")(_clean_notes)


class ReviewUpdate(BaseModel):
    """Send only what you want to change. comment: null (or "") removes the comment."""

    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)

    _strip_comment = field_validator("comment")(_clean_notes)

    @model_validator(mode="after")
    def rating_cannot_be_null(self):
        if "rating" in self.model_fields_set and self.rating is None:
            raise ValueError("rating cannot be null")
        return self


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    menu_item_id: int
    rating: int
    comment: str | None
    created_at: UTCDateTime
    updated_at: UTCDateTime | None  # set only if the review was edited
    reviewer: ReviewerOut = Field(validation_alias="user")


class MenuItemListOut(MenuItemOut):
    """Menu item with its rating summary (used in the menu list)."""

    average_rating: float | None  # null when there are no reviews yet
    review_count: int


class MenuItemDetailOut(MenuItemListOut):
    """Menu item details: the rating summary plus the newest reviews."""

    reviews: list[ReviewOut]
