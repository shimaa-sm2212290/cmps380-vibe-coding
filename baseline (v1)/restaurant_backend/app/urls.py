"""Turn stored picture paths like "/uploads/menu/3-ab12.png" into full URLs
("http://127.0.0.1:8000/uploads/menu/3-ab12.png") that a frontend running on a
different port can load directly."""
from contextvars import ContextVar

from . import config

_request_base_url: ContextVar[str | None] = ContextVar("request_base_url", default=None)


def set_request_base_url(url: str) -> None:
    _request_base_url.set(url.rstrip("/"))


def absolute_url(path: str | None) -> str | None:
    if not path:
        return None
    if path.startswith(("http://", "https://")):
        return path
    base = config.PUBLIC_BASE_URL or _request_base_url.get() or ""
    return f"{base}{path}"
