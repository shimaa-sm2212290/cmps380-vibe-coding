from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..schemas import UserOut, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserOut)
def update_me(
    data: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.name is not None:
        current_user.name = data.name.strip()

    if data.email is not None:
        new_email = data.email.lower()
        if new_email != current_user.email:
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
