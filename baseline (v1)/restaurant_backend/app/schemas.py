from decimal import Decimal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)

from .models import MenuCategory, UserRole


# ---------- auth / users ----------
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
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: UserRole


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    email: EmailStr | None = None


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
    price: Decimal
    image: str | None  # e.g. "/uploads/menu/3-ab12....jpg"; null if no picture
    available: bool

    @field_serializer("price")
    def serialize_price(self, v: Decimal) -> float:
        # Send prices to the frontend as plain JSON numbers (e.g. 9.5)
        return float(v)
