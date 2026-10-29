import hashlib
import hmac
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from . import config
from .models import User

_ph = PasswordHasher()


# ---------- passwords ----------
def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _ph.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


# ---------- tokens ----------
def _create_token(claims: dict, expires_minutes: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {**claims, "iat": now, "exp": now + timedelta(minutes=expires_minutes)}
    return jwt.encode(payload, config.SECRET_KEY, algorithm=config.ALGORITHM)


def create_access_token(user_id: int) -> str:
    return _create_token(
        {"sub": str(user_id), "type": "access"}, config.ACCESS_TOKEN_EXPIRE_MINUTES
    )


def _fingerprint(password_hash: str) -> str:
    return hashlib.sha256(password_hash.encode()).hexdigest()[:16]


def create_reset_token(user: User) -> str:
    # The fingerprint ties the token to the user's CURRENT password hash,
    # so once the password is changed the token can no longer be reused.
    return _create_token(
        {"sub": str(user.id), "type": "reset", "pwd": _fingerprint(user.password_hash)},
        config.RESET_TOKEN_EXPIRE_MINUTES,
    )


def decode_token(token: str, expected_type: str) -> dict | None:
    """Return the payload if the token is valid and of the expected type."""
    try:
        payload = jwt.decode(token, config.SECRET_KEY, algorithms=[config.ALGORITHM])
    except jwt.PyJWTError:
        return None
    if payload.get("type") != expected_type:
        return None
    return payload


def reset_token_matches_user(payload: dict, user: User) -> bool:
    return hmac.compare_digest(
        str(payload.get("pwd", "")), _fingerprint(user.password_hash)
    )
