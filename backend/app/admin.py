"""A single shared password for the admin page, set in ADMIN_PASSWORD.

Signing in sets an HttpOnly cookie holding an expiry time and an HMAC of it.
The HMAC key comes from the password, so changing the password signs everyone out.
Without ADMIN_PASSWORD the admin endpoints are closed.
"""

import hashlib
import hmac
import os
import time
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from .ratelimit import RateLimiter

router = APIRouter(prefix="/api/admin")

COOKIE = "admin_session"
SESSION_SECONDS = 12 * 60 * 60

login_attempts = RateLimiter([(5, 60), (30, 86_400)])


def _password() -> str | None:
    return os.environ.get("ADMIN_PASSWORD") or None


def _sign(password: str, expires: int) -> str:
    key = hashlib.sha256(f"admin-session:{password}".encode()).digest()
    return hmac.new(key, str(expires).encode(), hashlib.sha256).hexdigest()


def is_admin(request: Request) -> bool:
    password = _password()
    token = request.cookies.get(COOKIE, "")
    expires, _, signature = token.partition(".")
    if password is None or not expires.isdigit() or int(expires) < time.time():
        return False
    return hmac.compare_digest(signature, _sign(password, int(expires)))


def require_admin(request: Request) -> None:
    if _password() is None:
        raise HTTPException(503, "The admin page isn't set up on this server.")
    if not is_admin(request):
        raise HTTPException(401, "Sign in to see this.")


Admin = Annotated[None, Depends(require_admin)]


class LoginIn(BaseModel):
    password: str = Field(max_length=200)


@router.get("/session")
def session(request: Request) -> dict[str, bool]:
    return {"configured": _password() is not None, "signed_in": is_admin(request)}


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response) -> dict[str, bool]:
    password = _password()
    if password is None:
        raise HTTPException(503, "The admin page isn't set up on this server.")
    ip = request.client.host if request.client else "unknown"
    if not login_attempts.allow(ip):
        raise HTTPException(429, "Too many attempts. Please wait a minute.")
    if not hmac.compare_digest(body.password.encode(), password.encode()):
        raise HTTPException(401, "That password isn't right.")

    expires = int(time.time()) + SESSION_SECONDS
    response.set_cookie(
        COOKIE,
        f"{expires}.{_sign(password, expires)}",
        max_age=SESSION_SECONDS,
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="strict",
        path="/api",
    )
    return {"configured": True, "signed_in": True}


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(COOKIE, path="/api")
    return {"configured": _password() is not None, "signed_in": False}
