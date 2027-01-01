"""The public side of SmartBI: gives each browser its own chats and hides the rest of ADK's API server.

ADK's server trusts the user ID in the request. This gateway sets that ID itself, from a secret cookie,
and passes on only the five calls the page needs.

  GET    /api/chats          list this browser's chats
  POST   /api/chats          start a chat: {"title": "..."}
  GET    /api/chats/{id}     one chat with its events
  DELETE /api/chats/{id}     delete a chat
  POST   /api/chats/{id}/ask ask a question: {"question": "..."}; answers with ADK's event stream
"""

import hashlib
import json
import re
import secrets
from http.cookies import CookieError, SimpleCookie
from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse

COOKIE = "smartbi_browser"
COOKIE_DAYS = 180
MAX_BODY = 20_000
MAX_QUESTION = 2_000
MAX_TITLE = 80
CHAT_PATH = re.compile(r"^/api/chats(?:/(?P<id>[A-Za-z0-9_-]{1,128})(?P<ask>/ask)?)?$")
TOKEN = re.compile(r"^[A-Za-z0-9_-]{43}$")


class Gateway:
    def __init__(self, adk_server, pages, app_name: str):
        self.adk_server, self.pages, self.app_name = adk_server, pages, app_name

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            return await self.adk_server(scope, receive, send)
        if scope["type"] != "http":
            return  # no WebSocket endpoints
        path = scope["path"]
        if path == "/health":
            return await JSONResponse({"status": "ok"})(scope, receive, send)
        if not path.startswith("/api/"):
            return await self.pages(scope, receive, send)
        response = await self._api(scope, receive, send)
        if response is not None:
            await response(scope, receive, send)

    async def _api(self, scope, receive, send):
        headers, method = Headers(scope=scope), scope["method"]
        match = CHAT_PATH.match(scope["path"])
        chat_id, ask = (match["id"], bool(match["ask"])) if match else (None, False)
        allowed = match and method in (("POST",) if ask else ("GET", "DELETE") if chat_id else ("GET", "POST"))
        if not allowed:
            return JSONResponse({"detail": "Not found"}, 404)
        origin = headers.get("origin")
        if origin and urlsplit(origin).netloc != headers.get("host"):
            return JSONResponse({"detail": "Requests from other sites are not allowed"}, 403)

        token = _read_cookie(headers.get("cookie", ""))
        new_token = None if token else secrets.token_urlsafe(32)
        # The database stores a hash, so reading it does not reveal anyone's cookie
        user = "b_" + hashlib.sha256((token or new_token).encode()).hexdigest()[:40]
        sessions = f"/apps/{self.app_name}/users/{user}/sessions"

        body = b""
        if method == "POST":
            if not headers.get("content-type", "").startswith("application/json"):
                return JSONResponse({"detail": "Send JSON"}, 415)
            try:
                data = json.loads(await _read_body(receive))
                text = data["question" if ask else "title"]
                text = text.strip()
            except (ValueError, KeyError, TypeError, AttributeError):
                return JSONResponse({"detail": "The request is not valid"}, 400)
            if not text or len(text) > MAX_QUESTION:
                return JSONResponse({"detail": f"Write a question of 1 to {MAX_QUESTION} characters"}, 400)
            if ask:
                target = "/run_sse"
                body = json.dumps({
                    "app_name": self.app_name, "user_id": user, "session_id": chat_id, "streaming": True,
                    "new_message": {"role": "user", "parts": [{"text": text}]},
                }).encode()
            else:
                target = sessions
                body = json.dumps({"state": {"title": text[:MAX_TITLE]}}).encode()
        else:
            target = f"{sessions}/{chat_id}" if chat_id else sessions

        inner = {
            **scope, "path": target, "raw_path": target.encode(), "query_string": b"",
            "headers": [(b"host", b"127.0.0.1"), (b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode())],
        }
        sent = False

        async def inner_receive():
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()  # passes on a closed browser tab, so the run stops

        async def inner_send(message):
            if message["type"] == "http.response.start":
                out = MutableHeaders(scope=message)
                out["cache-control"] = "no-store"
                out["x-accel-buffering"] = "no"
                if new_token:
                    secure = "; Secure" if headers.get("x-forwarded-proto") == "https" else ""
                    out.append("set-cookie", f"{COOKIE}={new_token}; Path=/; Max-Age={COOKIE_DAYS * 86400}; "
                                             f"HttpOnly; SameSite=Lax{secure}")
            await send(message)

        await self.adk_server(inner, inner_receive, inner_send)


def _read_cookie(header: str) -> str | None:
    try:
        morsel = SimpleCookie(header).get(COOKIE)
    except CookieError:
        return None
    return morsel.value if morsel and TOKEN.match(morsel.value) else None


async def _read_body(receive) -> bytes:
    body, more = b"", True
    while more:
        message = await receive()
        if message["type"] == "http.disconnect":
            raise ValueError("closed")
        body += message.get("body", b"")
        more = message.get("more_body", False)
        if len(body) > MAX_BODY:
            raise ValueError("too large")
    return body
