"""Simple in-memory rate limiting (sliding window) for the auth endpoints.

Used to slow down password guessing on POST /auth/login and to stop floods of
POST /auth/register, where every request runs the (deliberately slow) argon2
password hash.

Limits are checked BEFORE any password is hashed or verified, so a blocked
request costs the server almost nothing.

Limitations (fine for this single-process SQLite app):
* Counters live in this process's memory. They reset when the server restarts,
  and with several worker processes (uvicorn --workers N) each worker counts on
  its own. For a multi-server deployment use a shared store such as Redis.
* The client IP is `request.client.host`. Behind a reverse proxy that is the
  proxy's address; start uvicorn with
      --proxy-headers --forwarded-allow-ips="<proxy ip>"
  so it takes the real client IP from X-Forwarded-For. Never trust that header
  from arbitrary clients: anyone can fake it.
"""
import math
import threading
import time
from collections import deque

from fastapi import HTTPException, Request, status

from . import config


class SlidingWindowLimiter:
    """Allow at most `max_hits` hits per key within the last `window_seconds`."""

    # Clean out keys with no recent hits every this many calls, so memory can't
    # grow forever when an attacker uses many different emails or IPs.
    _CLEANUP_EVERY = 1000

    def __init__(self, max_hits: int, window_seconds: float, name: str = ""):
        if max_hits < 1 or window_seconds <= 0:
            raise ValueError("max_hits must be >= 1 and window_seconds > 0")
        self.max_hits = max_hits
        self.window = float(window_seconds)
        self.name = name
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()  # sync endpoints run in a thread pool
        self._calls = 0

    def hit(self, key: str) -> float | None:
        """Record one attempt for `key`.

        Returns None if it is allowed, otherwise the number of seconds until the
        next attempt will be allowed (the attempt is then NOT recorded, so a
        client that keeps hammering doesn't extend its own block forever).
        """
        now = time.monotonic()
        with self._lock:
            self._calls += 1
            if self._calls % self._CLEANUP_EVERY == 0:
                self._cleanup(now)

            hits = self._hits.get(key)
            if hits is None:
                hits = self._hits[key] = deque()
            cutoff = now - self.window
            while hits and hits[0] <= cutoff:
                hits.popleft()

            if len(hits) >= self.max_hits:
                return max(hits[0] + self.window - now, 0.0)
            hits.append(now)
            return None

    def reset(self, key: str) -> None:
        """Forget all attempts for `key` (e.g. after a successful login)."""
        with self._lock:
            self._hits.pop(key, None)

    def clear(self) -> None:
        """Forget everything (used by tests)."""
        with self._lock:
            self._hits.clear()

    def _cleanup(self, now: float) -> None:
        cutoff = now - self.window
        stale = [k for k, h in self._hits.items() if not h or h[-1] <= cutoff]
        for k in stale:
            del self._hits[k]


# ---------- the limiters used by the API ----------
# Login: per email (protects one account from guessing) AND per IP (stops one
# client from trying many accounts). The IP limit is higher because several
# people can share one IP (office, mobile network).
login_email_limiter = SlidingWindowLimiter(
    config.LOGIN_MAX_PER_EMAIL, config.LOGIN_WINDOW_SECONDS, "login-email"
)
login_ip_limiter = SlidingWindowLimiter(
    config.LOGIN_MAX_PER_IP, config.LOGIN_WINDOW_SECONDS, "login-ip"
)
# Register: per IP, since every registration runs an expensive password hash.
register_ip_limiter = SlidingWindowLimiter(
    config.REGISTER_MAX_PER_IP, config.REGISTER_WINDOW_SECONDS, "register-ip"
)

# Confirming the current password (e.g. to change the email): per user, so
# someone holding a stolen token can't use it to guess the password.
password_confirm_limiter = SlidingWindowLimiter(
    config.LOGIN_MAX_PER_EMAIL, config.LOGIN_WINDOW_SECONDS, "password-confirm"
)

# Wrong username/password for the protected API docs, per IP.
docs_auth_limiter = SlidingWindowLimiter(
    config.LOGIN_MAX_PER_IP, config.LOGIN_WINDOW_SECONDS, "docs-auth"
)

ALL_LIMITERS = (
    login_email_limiter, login_ip_limiter, register_ip_limiter, password_confirm_limiter,
    docs_auth_limiter,
)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def enforce(limiter: SlidingWindowLimiter, key: str) -> None:
    """Raise 429 Too Many Requests if `key` is over `limiter`'s limit."""
    if not config.RATE_LIMIT_ENABLED:
        return
    retry_after = limiter.hit(key)
    if retry_after is not None:
        seconds = max(1, math.ceil(retry_after))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Please try again in {seconds} seconds.",
            headers={"Retry-After": str(seconds)},
        )
