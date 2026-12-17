"""Transaksi: penambahan stok + pengeluaran oli.

Stok tidak pernah disimpan statis — setiap operasi memvalidasi invarian
sisa stok >= 0, lalu stok turunan otomatis dari perhitungan transaksi.
Transaksi tidak pernah dihapus keras: dibatalkan (soft) agar riwayat
tetap dapat ditelusuri, dan setiap perubahan tercatat di audit_logs.
"""

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import get_current_user, require_admin
from lib.db import db
from lib.dates import today_iso
from lib.stock import aware_doc, remaining_for, stocks_map, write_audit
from models.app import (
    Addition,
    AdditionCreate,
    AdditionUpdate,
    Usage,
    UsageCreate,
    UsageUpdate,
)

router = APIRouter(dependencies=[Depends(get_current_user)])


def _future_date_error() -> HTTPException:
    return HTTPException(status_code=400, detail="Tanggal tidak boleh di masa depan.")


def _date_query(date_from: str | None, date_to: str | None) -> dict:
    q: dict = {}
    if date_from:
        q["$gte"] = date_from
    if date_to:
        q["$lte"] = date_to
    return q


# ------------------------------------------------------------------ penambahan stok
@router.get("/additions", response_model=list[Addition])
async def list_additions(
    date_from: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    date_to: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    oil_type_id: str | None = None,
) -> list[Addition]:
    query: dict = {}
    date_q = _date_query(date_from, date_to)
    if date_q:
        query["date"] = date_q
    if oil_type_id:
        query["oil_type_id"] = oil_type_id
    docs = await db.additions.find(query, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(300)
    return [Addition(**aware_doc(d)) for d in docs]


@router.post("/additions", response_model=Addition)
async def create_addition(input: AdditionCreate, user: dict = Depends(require_admin)) -> Addition:
    oil = await db.oil_types.find_one({"id": input.oil_type_id})
    if not oil:
        raise HTTPException(status_code=404, detail="Jenis oli tidak ditemukan.")
    if input.date > today_iso():
        raise _future_date_error()
    addition = Addition(oil_type_name=oil["name"], admin_id=user["id"], admin_name=user["name"], **input.model_dump())
    await db.additions.insert_one(addition.model_dump())
    await write_audit(user, "additions", "create", addition.id, f"Penambahan {oil['name']} {input.quantity} L")
    return addition


@router.put("/additions/{id}", response_model=Addition)
async def update_addition(id: str, input: AdditionUpdate, user: dict = Depends(require_admin)) -> Addition:
    addition = await db.additions.find_one({"id": id})
    if not addition:
        raise HTTPException(status_code=404, detail="Data penambahan tidak ditemukan.")
    if addition["status"] != "aktif":
        raise HTTPException(status_code=400, detail="Transaksi yang sudah dibatalkan tidak dapat diubah.")
    updates = input.model_dump(exclude_unset=True)
    new_qty = updates.get("quantity", addition["quantity"])
    new_oil_id = updates.get("oil_type_id", addition["oil_type_id"])
    new_date = updates.get("date", addition["date"])
    if new_date > today_iso():
        raise _future_date_error()
    oil = await db.oil_types.find_one({"id": new_oil_id})
    if not oil:
        raise HTTPException(status_code=404, detail="Jenis oli tidak ditemukan.")
    same_oil = new_oil_id == addition["oil_type_id"]
    if same_oil:
        # stocks_map sudah menghitung doc lama; koreksi qty lama lalu tambah qty baru
        projected = await remaining_for(new_oil_id) - addition["quantity"] + new_qty
    else:
        projected = await remaining_for(new_oil_id) + new_qty
        old_after = await remaining_for(addition["oil_type_id"]) - addition["quantity"]
        if old_after < 0:
            raise HTTPException(
                status_code=400,
                detail="Perubahan membuat sisa stok jenis oli sebelumnya menjadi minus. Batalkan saja transaksi ini jika salah input.",
            )
    if projected < 0:
        raise HTTPException(
            status_code=400,
            detail=f"Perubahan membuat sisa stok menjadi minus ({projected} L). Sesuaikan jumlah penambahan.",
        )
    updates["oil_type_name"] = oil["name"]
    updates["revised"] = True
    await db.additions.update_one({"id": id}, {"$set": updates})
    await write_audit(user, "additions", "update", id, f"Koreksi penambahan {oil['name']} menjadi {new_qty} L")
    doc = await db.additions.find_one({"id": id}, {"_id": 0})
    return Addition(**aware_doc(doc))


@router.delete("/additions/{id}", response_model=Addition)
async def void_addition(id: str, user: dict = Depends(require_admin)) -> Addition:
    addition = await db.additions.find_one({"id": id})
    if not addition:
        raise HTTPException(status_code=404, detail="Data penambahan tidak ditemukan.")
    if addition["status"] != "aktif":
        raise HTTPException(status_code=400, detail="Transaksi ini sudah dibatalkan sebelumnya.")
    after = await remaining_for(addition["oil_type_id"]) - addition["quantity"]
    if after < 0:
        raise HTTPException(
            status_code=400,
            detail=f"Pembatalan membuat sisa stok menjadi minus ({after} L). Perbaiki lewat menu Stok Oli (ubah Stok Awal).",
        )
    await db.additions.update_one({"id": id}, {"$set": {"status": "dibatalkan"}})
    await write_audit(user, "additions", "void", id, f"Batalkan penambahan {addition['oil_type_name']} {addition['quantity']} L")
    doc = await db.additions.find_one({"id": id}, {"_id": 0})
    return Addition(**aware_doc(doc))


# ------------------------------------------------------------------ pengeluaran oli
@router.get("/usages", response_model=list[Usage])
async def list_usages(
    date_from: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    date_to: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    unit_id: str | None = None,
    oil_type_id: str | None = None,
    week: int | None = Query(default=None, ge=1, le=5),
) -> list[Usage]:
    query: dict = {"status": "aktif"}
    date_q = _date_query(date_from, date_to)
    if date_q:
        query["date"] = date_q
    if unit_id:
        query["unit_id"] = unit_id
    if oil_type_id:
        query["oil_type_id"] = oil_type_id
    if week:
        query["week_no"] = week
    docs = await db.usages.find(query, {"_id": 0}).sort([("date", -1), ("created_at", -1)]).to_list(300)
    return [Usage(**aware_doc(d)) for d in docs]


@router.post("/usages", response_model=Usage)
async def create_usage(input: UsageCreate, user: dict = Depends(require_admin)) -> Usage:
    oil = await db.oil_types.find_one({"id": input.oil_type_id})
    if not oil:
        raise HTTPException(status_code=404, detail="Jenis oli tidak ditemukan.")
    unit = await db.units.find_one({"id": input.unit_id})
    if not unit:
        raise HTTPException(status_code=404, detail="Unit tidak ditemukan.")
    if input.date > today_iso():
        raise _future_date_error()
    remaining = await remaining_for(input.oil_type_id)
    if input.quantity > remaining:
        raise HTTPException(
            status_code=400,
            detail=f"Stok {oil['name']} tidak mencukupi. Sisa stok {remaining} L, permintaan {input.quantity} L.",
        )
    usage = Usage(
        unit_code=unit["code"],
        oil_type_name=oil["name"],
        admin_id=user["id"],
        admin_name=user["name"],
        **input.model_dump(),
    )
    await db.usages.insert_one(usage.model_dump())
    await write_audit(user, "usages", "create", usage.id, f"Pengeluaran {oil['name']} {input.quantity} L untuk {unit['code']}")
    return usage


@router.put("/usages/{id}", response_model=Usage)
async def update_usage(id: str, input: UsageUpdate, user: dict = Depends(require_admin)) -> Usage:
    usage = await db.usages.find_one({"id": id})
    if not usage:
        raise HTTPException(status_code=404, detail="Data pengeluaran tidak ditemukan.")
    if usage["status"] != "aktif":
        raise HTTPException(status_code=400, detail="Transaksi yang sudah dibatalkan tidak dapat diubah.")
    updates = input.model_dump(exclude_unset=True)
    new_qty = updates.get("quantity", usage["quantity"])
    new_oil_id = updates.get("oil_type_id", usage["oil_type_id"])
    new_date = updates.get("date", usage["date"])
    if new_date > today_iso():
        raise _future_date_error()
    oil = await db.oil_types.find_one({"id": new_oil_id})
    if not oil:
        raise HTTPException(status_code=404, detail="Jenis oli tidak ditemukan.")
    unit = await db.units.find_one({"id": updates.get("unit_id", usage["unit_id"])})
    if not unit:
        raise HTTPException(status_code=404, detail="Unit tidak ditemukan.")
    same_oil = new_oil_id == usage["oil_type_id"]
    if same_oil:
        projected = await remaining_for(new_oil_id) + usage["quantity"] - new_qty
    else:
        projected = await remaining_for(new_oil_id) - new_qty
        if projected < 0:
            raise HTTPException(
                status_code=400,
                detail=f"Stok {oil['name']} tidak mencukupi. Sisa stok {projected + new_qty} L.",
            )
    if projected < 0:
        raise HTTPException(
            status_code=400,
            detail=f"Stok {oil['name']} tidak mencukupi. Sisa stok setelah perubahan menjadi minus ({projected} L).",
        )
    updates["oil_type_name"] = oil["name"]
    updates["unit_code"] = unit["code"]
    updates["revised"] = True
    await db.usages.update_one({"id": id}, {"$set": updates})
    await write_audit(user, "usages", "update", id, f"Koreksi pengeluaran {oil['name']} menjadi {new_qty} L untuk {unit['code']}")
    doc = await db.usages.find_one({"id": id}, {"_id": 0})
    return Usage(**aware_doc(doc))


@router.delete("/usages/{id}", response_model=Usage)
async def void_usage(id: str, user: dict = Depends(require_admin)) -> Usage:
    usage = await db.usages.find_one({"id": id})
    if not usage:
        raise HTTPException(status_code=404, detail="Data pengeluaran tidak ditemukan.")
    if usage["status"] != "aktif":
        raise HTTPException(status_code=400, detail="Transaksi ini sudah dibatalkan sebelumnya.")
    await db.usages.update_one({"id": id}, {"$set": {"status": "dibatalkan"}})
    await write_audit(user, "usages", "void", id, f"Batalkan pengeluaran {usage['oil_type_name']} {usage['quantity']} L ({usage['unit_code']})")
    doc = await db.usages.find_one({"id": id}, {"_id": 0})
    return Usage(**aware_doc(doc))
