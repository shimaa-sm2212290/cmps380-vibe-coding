from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..ratelimit import enforce, password_confirm_limiter
from ..schemas import UserOut, UserUpdate
from ..security import verify_password

router = APIRouter(prefix="/users", tags=["users"])


def _confirm_current_password(user: User, password: str | None) -> None:
    """Raise unless `password` is the user's current password.

    Uses 400/403, not 401: the token itself is fine, and a 401 would make the
    frontend log the user out.
    """
    if not password:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Enter your current password to change your email",
        )
    # Limited per user, BEFORE the (slow) hash check.
    enforce(password_confirm_limiter, str(user.id))
    if not verify_password(password, user.password_hash):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Current password is incorrect")
    password_confirm_limiter.reset(str(user.id))


@router.get("/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch(
    "/me",
    response_model=UserOut,
    responses={
        400: {"description": "Email change without current_password"},
        403: {"description": "current_password is wrong"},
        429: {"description": "Too many wrong passwords; see the Retry-After header"},
    },
)
def update_me(
    data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Checked before anything is changed. Sending the same email again (the
    # profile form always sends it) is not a change and needs no password.
    new_email = data.email.lower() if data.email is not None else None
    email_changes = new_email is not None and new_email != current_user.email
    if email_changes:
        # Before the "already in use" check, so a stolen token alone can't be
        # used to find out which emails are registered.
        _confirm_current_password(current_user, data.current_password)

    if data.name is not None:
        current_user.name = data.name.strip()

    if email_changes:
        taken = db.scalar(select(User).where(User.email == new_email))
        if taken:
            raise HTTPException(status.HTTP_409_CONFLICT, "Email is already in use")
        current_user.email = new_email

    # phone / location: only touched when sent; "" or null clears them
    if "phone" in data.model_fields_set:
        current_user.phone = data.phone
    if "location" in data.model_fields_set:
        current_user.location = data.location

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already in use")
    db.refresh(current_user)
    return current_user
