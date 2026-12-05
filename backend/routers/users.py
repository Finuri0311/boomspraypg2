"""Manajemen pengguna (admin): tambah, ubah role/status, reset password."""

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import hash_password, require_admin
from lib.db import db
from lib.stock import aware_doc, write_audit
from models.app import User, UserCreate, UserUpdate

router = APIRouter(dependencies=[Depends(require_admin)])


@router.get("/users", response_model=list[User])
async def list_users() -> list[User]:
    docs = await db.users.find({}, {"_id": 0}).sort([("role", 1), ("username", 1)]).to_list(200)
    return [User(**aware_doc(d)) for d in docs]


@router.post("/users", response_model=User)
async def create_user(input: UserCreate, user: dict = Depends(require_admin)) -> User:
    username = input.username.strip().lower()
    if await db.users.find_one({"username": username}):
        raise HTTPException(status_code=400, detail=f"Username '{username}' sudah digunakan.")
    account = User(name=input.name.strip(), username=username, role=input.role)
    doc = account.model_dump()
    doc["password_hash"] = hash_password(input.password)
    await db.users.insert_one(doc)
    await write_audit(user, "users", "create", account.id, f"Tambah pengguna {username} ({input.role})")
    return account


@router.put("/users/{id}", response_model=User)
async def update_user(id: str, input: UserUpdate, user: dict = Depends(require_admin)) -> User:
    target = await db.users.find_one({"id": id})
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
    updates = input.model_dump(exclude_unset=True)
    if id == user["id"] and (("role" in updates and updates["role"] != "admin") or updates.get("active") is False):
        raise HTTPException(status_code=400, detail="Anda tidak dapat menonaktifkan atau menurunkan peran akun sendiri.")
    if "role" in updates and target["role"] == "admin" and updates["role"] == "supervisor":
        admins = await db.users.count_documents({"role": "admin", "active": True})
        if admins <= 1:
            raise HTTPException(status_code=400, detail="Minimal harus ada satu admin yang aktif.")
    if input.password is not None:
        updates["password_hash"] = hash_password(input.password)
    await db.users.update_one({"id": id}, {"$set": updates})
    await write_audit(user, "users", "update", id, f"Ubah pengguna {target['username']}")
    doc = await db.users.find_one({"id": id}, {"_id": 0})
    return User(**aware_doc(doc))
