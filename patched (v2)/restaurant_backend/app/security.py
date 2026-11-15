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
    # check_secret_key() raises if the key is missing/default/weak, so a token can
    # never be signed with a key an attacker could know.
    return jwt.encode(payload, config.check_secret_key(), algorithm=config.ALGORITHM)


def create_access_token(user: User) -> str:
    # "ver" = the user's token_version right now. Logging out raises the stored
    # value, after which this token no longer matches and is rejected.
    return _create_token(
        {"sub": str(user.id), "type": "access", "ver": user.token_version},
        config.ACCESS_TOKEN_EXPIRE_MINUTES,
    )


def access_token_matches_user(payload: dict, user: User) -> bool:
    """True if the token was issued for the user's current token_version."""
    ver = payload.get("ver")
    # bool is a subclass of int in Python; don't let `true` stand in for 1
    if not isinstance(ver, int) or isinstance(ver, bool):
        return False  # e.g. tokens issued before token_version existed
    return ver == user.token_version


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
        payload = jwt.decode(
            token,
            config.check_secret_key(),
            algorithms=[config.ALGORITHM],
            options={"require": ["exp", "iat", "sub", "type"]},
        )
    except jwt.PyJWTError:
        return None
    if payload.get("type") != expected_type:
        return None
    return payload


def reset_token_matches_user(payload: dict, user: User) -> bool:
    return hmac.compare_digest(
        str(payload.get("pwd", "")), _fingerprint(user.password_hash)
    )
