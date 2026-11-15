"""The interactive API docs (/docs, /redoc, /openapi.json), depending on ENVIRONMENT.

* development (default): FastAPI's normal, open docs.
* production without DOCS_USERNAME/DOCS_PASSWORD: no docs at all (404).
* production with both set: the docs are served from the routes below, and the
  browser asks for that username and password (HTTP Basic auth). The browser
  sends them again automatically when the docs page loads /openapi.json.

Use HTTPS in production: Basic auth sends the password with every request.
"""
import secrets

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, status
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials

from . import config
from .ratelimit import client_ip, docs_auth_limiter, enforce

DOCS_URL = "/docs"
REDOC_URL = "/redoc"
OPENAPI_URL = "/openapi.json"

_basic = HTTPBasic(realm="API docs", auto_error=False)


def require_docs_login(
    request: Request,
    credentials: HTTPBasicCredentials | None = Depends(_basic),
) -> None:
    ask = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Log in to see the API docs",
        headers={"WWW-Authenticate": 'Basic realm="API docs"'},
    )
    if credentials is None:  # first visit: make the browser show its login box
        raise ask
    # compare_digest on both parts (always both, so timing reveals nothing)
    user_ok = secrets.compare_digest(
        credentials.username.encode(), config.DOCS_USERNAME.encode()
    )
    pass_ok = secrets.compare_digest(
        credentials.password.encode(), config.DOCS_PASSWORD.encode()
    )
    if not (user_ok and pass_ok):
        enforce(docs_auth_limiter, client_ip(request))  # 429 after too many wrong tries
        raise ask


def fastapi_docs_kwargs() -> dict:
    """Arguments for FastAPI(...): keep FastAPI's own docs only when they are open."""
    if config.docs_mode() == "open":
        return {"docs_url": DOCS_URL, "redoc_url": REDOC_URL, "openapi_url": OPENAPI_URL}
    return {"docs_url": None, "redoc_url": None, "openapi_url": None}


def install_protected_docs(app: FastAPI) -> None:
    """Add password-protected docs routes, if the configuration asks for them."""
    if config.docs_mode() != "protected":
        return

    router = APIRouter(include_in_schema=False, dependencies=[Depends(require_docs_login)])

    @router.get(OPENAPI_URL)
    def openapi_json() -> JSONResponse:
        return JSONResponse(app.openapi())

    @router.get(DOCS_URL)
    def swagger_ui() -> HTMLResponse:
        return get_swagger_ui_html(openapi_url=OPENAPI_URL, title=f"{app.title} - docs")

    @router.get(REDOC_URL)
    def redoc() -> HTMLResponse:
        return get_redoc_html(openapi_url=OPENAPI_URL, title=f"{app.title} - ReDoc")

    app.include_router(router)
