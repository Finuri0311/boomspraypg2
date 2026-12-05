"""Custom username/password auth (user's explicit choice, not Emergent-managed).

pbkdf2 password hashes + opaque session tokens in an httpOnly cookie.
Sessions live in the `sessions` collection; `/auth/me` answers "who am I".
"""

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, Response

from lib.db import db

COOKIE_NAME = "session_token"
SESSION_DAYS = 7
_PBKDF2_ITERATIONS = 120_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _PBKDF2_ITERATIONS)
    return f"pbkdf2${salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
    except (ValueError, AttributeError):
        return False
    check = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _PBKDF2_ITERATIONS)
    return hmac.compare_digest(check.hex(), digest)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


async def create_session(response: Response, user_id: str) -> None:
    token = str(uuid.uuid4())
    expires = utc_now() + timedelta(days=SESSION_DAYS)
    await db.sessions.insert_one(
        {"token": token, "user_id": user_id, "expires_at": expires, "created_at": utc_now()}
    )
    response.set_cookie(
        COOKIE_NAME,
        token,
        httponly=True,
        samesite="lax",
        path="/",
        max_age=SESSION_DAYS * 86400,
    )


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Belum login. Silakan masuk terlebih dahulu.")
    session = await db.sessions.find_one({"token": token})
    if not session:
        raise HTTPException(status_code=401, detail="Sesi berakhir. Silakan login kembali.")
    expires = session.get("expires_at")
    if isinstance(expires, datetime):
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if expires < utc_now():
            await db.sessions.delete_one({"token": token})
            raise HTTPException(status_code=401, detail="Sesi berakhir. Silakan login kembali.")
    user = await db.users.find_one({"id": session.get("user_id")}, {"_id": 0})
    if not user or not user.get("active", True):
        raise HTTPException(status_code=401, detail="Akun tidak aktif. Hubungi admin.")
    return user


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Hanya admin yang dapat melakukan tindakan ini.")
    return user
