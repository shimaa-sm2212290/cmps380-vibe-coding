from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..models import User, UserRole
from ..schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    TokenResponse,
    UserCreate,
)
from ..security import (
    create_access_token,
    create_reset_token,
    decode_token,
    hash_password,
    reset_token_matches_user,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.lower()))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: Session = Depends(get_db)):
    if _get_user_by_email(db, data.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already registered")

    user = User(
        name=data.name,
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        role=UserRole.customer,  # public registration always creates customers
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # two requests registering the same email at once
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email is already registered")
    db.refresh(user)

    return TokenResponse(access_token=create_access_token(user.id), user=user)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = _get_user_by_email(db, data.email)
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:  # checked after the password, so it can't reveal accounts
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been disabled")
    return TokenResponse(access_token=create_access_token(user.id), user=user)


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(data: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = _get_user_by_email(db, data.email)
    if user is not None and user.is_active:
        token = create_reset_token(user)
        link = f"{config.FRONTEND_URL}/reset-password?token={token}"
        # No real email yet: print the link to the server console instead.
        print(
            "\n" + "=" * 70
            + f"\nPASSWORD RESET LINK for {user.email}:\n{link}\n"
            + "=" * 70 + "\n",
            flush=True,
        )
    # Same response whether or not the email exists, so attackers
    # can't use this endpoint to discover which emails are registered.
    return MessageResponse(
        message="If that email is registered, a password reset link has been sent."
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(data: ResetPasswordRequest, db: Session = Depends(get_db)):
    invalid = HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired reset token")

    payload = decode_token(data.token, "reset")
    if payload is None:
        raise invalid
    try:
        user = db.get(User, int(payload["sub"]))
    except (KeyError, ValueError):
        raise invalid
    if user is None or not user.is_active or not reset_token_matches_user(payload, user):
        raise invalid

    user.password_hash = hash_password(data.new_password)
    db.commit()
    return MessageResponse(message="Password has been reset. You can now log in.")
