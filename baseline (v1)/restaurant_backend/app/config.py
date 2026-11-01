import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# IMPORTANT: set a real secret in production, e.g. generate one with:
#   python -c "import secrets; print(secrets.token_urlsafe(48))"
DEFAULT_SECRET_KEY = "dev-only-secret-change-me-please-use-a-real-one"
SECRET_KEY = os.getenv("SECRET_KEY", DEFAULT_SECRET_KEY)
ALGORITHM = "HS256"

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
