from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.requests import Request

from app import config, models  # noqa: F401  (ensures models are registered)
from app.database import Base, engine
from app.docs import fastapi_docs_kwargs, install_protected_docs
from app.legacy import (
    add_order_delivery_columns,
    add_user_profile_columns,
    add_user_token_version_column,
    upgrade_menu_categories,
)
from app.routers import admin, auth, cart, coupons, menu, orders, reviews, staff, users
from app.security_headers import SecurityHeadersMiddleware
from app.urls import set_request_base_url

# Refuse to start with a missing, default or weak SECRET_KEY. This runs when the
# module is imported, so `uvicorn main:app` stops with an error before it ever
# accepts a request.
try:
    config.check_secret_key()
except config.InsecureSecretKeyError as exc:
    raise SystemExit(f"FATAL: refusing to start: {exc}") from None

# Same for a half or weak docs login in production (see app/docs.py).
try:
    config.docs_mode()
except config.InsecureDocsConfigError as exc:
    raise SystemExit(f"FATAL: refusing to start: {exc}") from None


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all tables on startup (SQLite file: restaurant.db)
    Base.metadata.create_all(bind=engine)
    # an old database gets the token_version column (needed for logout)
    add_user_token_version_column(engine)
    # an old database gets the delivery columns on its orders table
    add_order_delivery_columns(engine)
    add_user_profile_columns(engine)  # phone and location on users
    # an old database with "food"/"drink" categories is moved to the six new ones
    for name in upgrade_menu_categories(engine):
        print(f"NOTE: menu item '{name}' got a default category; check it.", flush=True)
    yield


class RequestBaseUrlMiddleware:
    """Remembers the address the API was reached on, so responses can contain
    full picture URLs (see app/urls.py)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            set_request_base_url(str(Request(scope).base_url))
        await self.app(scope, receive, send)


class PictureFiles(StaticFiles):
    """Serves uploaded pictures. Every upload gets a brand-new file name, so a file
    never changes and browsers may keep it for a long time."""

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response


app = FastAPI(
    title="Restaurant Ordering API",
    version="0.9.0",
    lifespan=lifespan,
    # open in development; off, or behind a login, with ENVIRONMENT=production
    **fastapi_docs_kwargs(),
)

app.add_middleware(RequestBaseUrlMiddleware)
# Added last = outermost, so it also answers browsers' "preflight" (OPTIONS) requests
# and adds the CORS headers to every response, including errors and picture files.
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=config.LOCALHOST_ORIGIN_REGEX if config.CORS_ALLOW_LOCALHOST else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=600,  # browsers may cache the preflight answer for 10 minutes
)
# Added after CORS = outermost of all, so EVERY response gets the security
# headers: normal answers, errors, CORS preflights and picture files.
app.add_middleware(SecurityHeadersMiddleware)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(menu.router)
app.include_router(reviews.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(coupons.router)
app.include_router(staff.router)
app.include_router(admin.router)
install_protected_docs(app)  # only does something in production with DOCS_USERNAME/PASSWORD


# Backup for app/ids.py: every ID and offset is already range-checked (422), but
# if a number too large for SQLite ever reaches the database through a new
# endpoint, answer 422 instead of crashing with a 500.
@app.exception_handler(OverflowError)
async def number_too_large(request: Request, exc: OverflowError) -> JSONResponse:
    print(f"OverflowError on {request.method} {request.url.path}: {exc} "
          "(add a range check, see app/ids.py)", flush=True)
    return JSONResponse(status_code=422, content={"detail": "A number in the request is too large"})

# Serve uploaded menu pictures at /uploads/menu/<file>
(config.UPLOAD_DIR / "menu").mkdir(parents=True, exist_ok=True)
app.mount("/uploads", PictureFiles(directory=config.UPLOAD_DIR), name="uploads")


@app.get("/")
def root():
    return {"message": "Restaurant Ordering API is running"}


@app.get("/health")
def health():
    return {"status": "ok"}
