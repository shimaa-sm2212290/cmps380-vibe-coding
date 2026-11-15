import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# SECRET_KEY signs every login token. Anyone who knows it can forge a token for
# ANY user (including admins), so there is deliberately NO fallback value: the
# server refuses to start without a real one. Generate one with:
#   python -c "import secrets; print(secrets.token_urlsafe(48))"
SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
ALGORITHM = "HS256"
MIN_SECRET_KEY_LENGTH = 32

# Values that were shipped with this project (in code or in the README). They are
# public, so they are rejected even though they are long enough.
KNOWN_INSECURE_SECRET_KEYS = frozenset({
    "dev-only-secret-change-me-please-use-a-real-one",  # the old built-in default
    "any-long-random-string-at-least-32-characters",    # the README example
    "change-me",
    "changeme",
    "secret",
})
# Kept so older code that refers to it still imports; it is never used as a key.
DEFAULT_SECRET_KEY = "dev-only-secret-change-me-please-use-a-real-one"


class InsecureSecretKeyError(RuntimeError):
    """SECRET_KEY is missing, a known public value, or too short."""


def check_secret_key(secret_key: str | None = None) -> str:
    """Return the secret key, or raise InsecureSecretKeyError if it is unsafe.

    Called when the server starts (main.py) and every time a token is signed or
    checked (security.py), so a token can never be made with a weak key.
    """
    key = SECRET_KEY if secret_key is None else secret_key.strip()
    fix = (
        'Generate one with:  python -c "import secrets; print(secrets.token_urlsafe(48))"\n'
        "and set it as the SECRET_KEY environment variable before starting the server."
    )
    if not key:
        raise InsecureSecretKeyError("SECRET_KEY is not set. " + fix)
    if key in KNOWN_INSECURE_SECRET_KEYS:
        raise InsecureSecretKeyError(
            "SECRET_KEY is set to a default/example value that is publicly known. " + fix
        )
    if len(key) < MIN_SECRET_KEY_LENGTH:
        raise InsecureSecretKeyError(
            f"SECRET_KEY is too short ({len(key)} characters, need at least "
            f"{MIN_SECRET_KEY_LENGTH}). " + fix
        )
    return key

# ---------- environment / API docs ----------
# ENVIRONMENT=production hides the interactive API docs (/docs, /redoc and
# /openapi.json), which otherwise show every endpoint and field to anyone.
# Optionally set DOCS_USERNAME and DOCS_PASSWORD to keep them, behind a login
# (HTTP Basic auth: the browser asks for the username and password).
# In any other environment (default: development) the docs are open.
ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
IS_PRODUCTION = ENVIRONMENT in ("production", "prod")
DOCS_USERNAME = os.getenv("DOCS_USERNAME", "").strip()
DOCS_PASSWORD = os.getenv("DOCS_PASSWORD", "")
MIN_DOCS_PASSWORD_LENGTH = 12


class InsecureDocsConfigError(RuntimeError):
    """DOCS_USERNAME / DOCS_PASSWORD are set up in an unsafe or incomplete way."""


def docs_mode() -> str:
    """How the docs are served: "open", "protected" or "disabled".

    Raises InsecureDocsConfigError for a half or weak setup, so a typo can't
    leave the docs open (or locked with a guessable password) by accident.
    """
    if not IS_PRODUCTION:
        return "open"
    if not DOCS_USERNAME and not DOCS_PASSWORD:
        return "disabled"
    if not DOCS_USERNAME or not DOCS_PASSWORD:
        raise InsecureDocsConfigError(
            "Set BOTH DOCS_USERNAME and DOCS_PASSWORD to protect the API docs, "
            "or neither to turn them off in production."
        )
    if len(DOCS_PASSWORD) < MIN_DOCS_PASSWORD_LENGTH:
        raise InsecureDocsConfigError(
            f"DOCS_PASSWORD is too short (need at least {MIN_DOCS_PASSWORD_LENGTH} characters)."
        )
    return "protected"


# ---------- rate limiting (see app/ratelimit.py) ----------
# Login: at most LOGIN_MAX_PER_EMAIL attempts for one email address and
# LOGIN_MAX_PER_IP attempts from one IP address within LOGIN_WINDOW_SECONDS.
# Register: at most REGISTER_MAX_PER_IP sign-ups from one IP per REGISTER_WINDOW_SECONDS.
# Extra requests get 429 Too Many Requests with a Retry-After header.
RATE_LIMIT_ENABLED = os.getenv("RATE_LIMIT_ENABLED", "true").strip().lower() in (
    "1", "true", "yes", "on",
)
LOGIN_MAX_PER_EMAIL = int(os.getenv("LOGIN_MAX_PER_EMAIL", "5"))
LOGIN_MAX_PER_IP = int(os.getenv("LOGIN_MAX_PER_IP", "20"))
LOGIN_WINDOW_SECONDS = int(os.getenv("LOGIN_WINDOW_SECONDS", "60"))
REGISTER_MAX_PER_IP = int(os.getenv("REGISTER_MAX_PER_IP", "5"))
REGISTER_WINDOW_SECONDS = int(os.getenv("REGISTER_WINDOW_SECONDS", "600"))

ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
RESET_TOKEN_EXPIRE_MINUTES = int(os.getenv("RESET_TOKEN_EXPIRE_MINUTES", "30"))

# Base URL of your frontend; used to build the password reset link
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")

# Browser origins (address of the frontend page: scheme + host + port) that may call
# this API, comma separated. localhost and 127.0.0.1 are DIFFERENT origins, so list the
# one you really type in the browser. Use "null" to allow pages opened straight from
# disk (file:///...), which browsers send as the origin "null".
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5500,http://127.0.0.1:5500",
    ).split(",")
    if o.strip()
]
# While developing, also accept ANY port on localhost / 127.0.0.1 / [::1]
# (e.g. http://127.0.0.1:8081). Set CORS_ALLOW_LOCALHOST=false in production.
CORS_ALLOW_LOCALHOST = os.getenv("CORS_ALLOW_LOCALHOST", "true").strip().lower() in (
    "1", "true", "yes", "on",
)
LOCALHOST_ORIGIN_REGEX = r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$"

# Public address of this API, used to build full picture URLs (image_url).
# Leave empty to use the address the request came in on (fine for development).
# Behind a proxy or in production set it, e.g. PUBLIC_BASE_URL=https://api.example.com
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")

# Where uploaded menu pictures are stored (served at /uploads/...)
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", BASE_DIR / "uploads"))
MAX_IMAGE_BYTES = int(os.getenv("MAX_IMAGE_BYTES", str(5 * 1024 * 1024)))  # 5 MB

# Most of one item a customer can put on a single cart line
MAX_ITEM_QUANTITY = 99

# Customers may only review items they have received in a COMPLETED order.
# Set the environment variable REVIEWS_REQUIRE_PURCHASE=false to let any
# logged-in user review any menu item.
REVIEWS_REQUIRE_PURCHASE = os.getenv("REVIEWS_REQUIRE_PURCHASE", "true").strip().lower() in (
    "1", "true", "yes", "on",
)
# How many (newest) reviews are included when an item's details are requested
DETAIL_REVIEW_LIMIT = 10
