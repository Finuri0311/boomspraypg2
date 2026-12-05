"""Idempotent seeding: akun, 3 jenis oli, 7 unit. Tidak pernah menimpa data yang ada."""

from lib.auth import hash_password
from lib.db import db
from models.app import new_id, utc_now

OIL_TYPES = [
    {"code": "hidrolik", "name": "Oli Hidrolik", "color": "#15803D", "initial_stock": 50, "min_stock": 10, "sort_order": 1},
    {"code": "rored", "name": "Oli Rored", "color": "#0284C7", "initial_stock": 40, "min_stock": 10, "sort_order": 2},
    {"code": "mesin", "name": "Oli Mesin", "color": "#D97706", "initial_stock": 60, "min_stock": 10, "sort_order": 3},
]

UNIT_CODES = ["BSC 05", "BSC 07", "BSC 08", "BSC 10", "BDF 02", "BDF 07", "BDF 09"]


async def ensure_seed() -> None:
    if await db.users.count_documents({}) == 0:
        await db.users.insert_many(
            [
                {
                    "id": new_id(),
                    "username": "admin",
                    "name": "Administrator",
                    "role": "admin",
                    "active": True,
                    "password_hash": hash_password("admin123"),
                    "created_at": utc_now(),
                },
                {
                    "id": new_id(),
                    "username": "supervisor",
                    "name": "Supervisor Lapangan",
                    "role": "supervisor",
                    "active": True,
                    "password_hash": hash_password("supervisor123"),
                    "created_at": utc_now(),
                },
            ]
        )
    if await db.oil_types.count_documents({}) == 0:
        await db.oil_types.insert_many([{**oil, "id": new_id(), "created_at": utc_now()} for oil in OIL_TYPES])
    if await db.units.count_documents({}) == 0:
        await db.units.insert_many(
            [
                {"id": new_id(), "code": code, "active": True, "sort_order": order, "created_at": utc_now()}
                for order, code in enumerate(UNIT_CODES, start=1)
            ]
        )
