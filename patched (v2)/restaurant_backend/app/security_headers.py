"""Adds security headers to every HTTP response the API sends.

X-Content-Type-Options: nosniff tells browsers to trust the Content-Type the
server sends instead of guessing ("sniffing") it. Without it, a file served as
an image or as JSON could be treated as HTML or JavaScript and run in the page.

Written as a plain ASGI middleware (not BaseHTTPMiddleware) so it also covers
streamed responses, static picture files and CORS preflight answers, and adds
no overhead to the request body.
"""
from starlette.types import ASGIApp, Message, Receive, Scope, Send

SECURITY_HEADERS: dict[str, str] = {
    "X-Content-Type-Options": "nosniff",
}


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp, headers: dict[str, str] | None = None):
        self.app = app
        raw = SECURITY_HEADERS if headers is None else headers
        self._headers = [(k.lower().encode("latin-1"), v.encode("latin-1")) for k, v in raw.items()]

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        started = False

        async def send_with_headers(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                headers = list(message.get("headers", []))
                present = {name.lower() for name, _ in headers}
                # don't override a value a route set on purpose
                headers.extend(h for h in self._headers if h[0] not in present)
                message["headers"] = headers
            await send(message)

        try:
            await self.app(scope, receive, send_with_headers)
        except Exception:
            # An unhandled error (a bug) would otherwise be answered by
            # Starlette's outermost error handler, which runs OUTSIDE every
            # middleware, so that 500 would lack the headers. Send it here
            # instead, then re-raise so the error is still logged as usual.
            if not started:
                await send_with_headers({
                    "type": "http.response.start",
                    "status": 500,
                    "headers": [(b"content-type", b"text/plain; charset=utf-8")],
                })
                await send({"type": "http.response.body", "body": b"Internal Server Error"})
            raise
