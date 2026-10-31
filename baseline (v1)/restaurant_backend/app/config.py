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

# Origins allowed to call the API from a browser (comma separated)
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://localhost:5173"
    ).split(",")
    if o.strip()
]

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
