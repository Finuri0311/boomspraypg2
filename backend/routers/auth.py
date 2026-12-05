"""Auth routes: login (username+password), me, logout. Sessions = httpOnly cookies."""

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from lib.auth import COOKIE_NAME, create_session, get_current_user, verify_password
from lib.db import db
from lib.stock import aware_doc
from models.app import LoginRequest, User

router = APIRouter()


@router.post("/auth/login", response_model=User)
async def login(input: LoginRequest, response: Response) -> User:
    username = input.username.strip().lower()
    user = await db.users.find_one({"username": username}, {"_id": 0})
    if not user or not verify_password(input.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Username atau password salah.")
    if not user.get("active", True):
        raise HTTPException(status_code=401, detail="Akun tidak aktif. Hubungi admin.")
    await create_session(response, user["id"])
    return User(**aware_doc(user))


@router.get("/auth/me", response_model=User)
async def me(user: dict = Depends(get_current_user)) -> User:
    return User(**aware_doc(user))


@router.post("/auth/logout")
async def logout(request: Request, response: Response) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if token:
        await db.sessions.delete_one({"token": token})
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}
