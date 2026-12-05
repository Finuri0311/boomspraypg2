"""Master data: jenis oli (stok dihitung otomatis) + unit boom sprayer."""

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import get_current_user, require_admin
from lib.db import db
from lib.stock import aware_doc, oil_status, oil_types_computed, stocks_map, write_audit
from models.app import OilTypeComputed, OilTypeUpdate, Unit, UnitCreate, UnitUpdate, new_id, utc_now

router = APIRouter(dependencies=[Depends(get_current_user)])


# ------------------------------------------------------------------ jenis oli
@router.get("/oil-types", response_model=list[OilTypeComputed])
async def list_oil_types() -> list[OilTypeComputed]:
    docs = await oil_types_computed()
    return [OilTypeComputed(**d) for d in docs]


@router.put("/oil-types/{id}", response_model=OilTypeComputed)
async def update_oil_type(id: str, input: OilTypeUpdate, user: dict = Depends(require_admin)) -> OilTypeComputed:
    oil = await db.oil_types.find_one({"id": id})
    if not oil:
        raise HTTPException(status_code=404, detail="Jenis oli tidak ditemukan.")
    updates = input.model_dump(exclude_unset=True)
    new_initial = updates.get("initial_stock", oil["initial_stock"])
    new_min = updates.get("min_stock", oil["min_stock"])
    stocks = await stocks_map()
    s = stocks.get(id, {"additions": 0.0, "usages": 0.0})
    remaining, _ = oil_status(new_initial, s["additions"], s["usages"], new_min)
    if remaining < 0:
        raise HTTPException(
            status_code=400,
            detail=f"Perubahan membuat sisa stok menjadi minus ({remaining} L). Sesuaikan jumlah Stok Awal.",
        )
    await db.oil_types.update_one({"id": id}, {"$set": updates})
    await write_audit(user, "oil_types", "update", id, f"Ubah data stok {oil['name']}")
    docs = await oil_types_computed()
    return OilTypeComputed(**next(d for d in docs if d["id"] == id))


# ------------------------------------------------------------------ unit
@router.get("/units", response_model=list[Unit])
async def list_units() -> list[Unit]:
    docs = await db.units.find({}, {"_id": 0}).sort("sort_order", 1).to_list(200)
    return [Unit(**aware_doc(d)) for d in docs]


@router.post("/units", response_model=Unit)
async def create_unit(input: UnitCreate, user: dict = Depends(require_admin)) -> Unit:
    code = input.code.strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Kode unit wajib diisi.")
    if await db.units.find_one({"code": code}):
        raise HTTPException(status_code=400, detail=f"Unit {code} sudah terdaftar.")
    top = await db.units.find_one({}, {"_id": 0}, sort=[("sort_order", -1)])
    unit = Unit(code=code, sort_order=(top.get("sort_order", 0) if top else 0) + 1)
    await db.units.insert_one(unit.model_dump())
    await write_audit(user, "units", "create", unit.id, f"Tambah unit {code}")
    return unit


@router.put("/units/{id}", response_model=Unit)
async def update_unit(id: str, input: UnitUpdate, user: dict = Depends(require_admin)) -> Unit:
    unit = await db.units.find_one({"id": id})
    if not unit:
        raise HTTPException(status_code=404, detail="Unit tidak ditemukan.")
    updates = input.model_dump(exclude_unset=True)
    if "code" in updates:
        code = str(updates["code"]).strip().upper()
        if not code:
            raise HTTPException(status_code=400, detail="Kode unit wajib diisi.")
        if await db.units.find_one({"code": code, "id": {"$ne": id}}):
            raise HTTPException(status_code=400, detail=f"Unit {code} sudah terdaftar.")
        updates["code"] = code
        # riwayat transaksi menyimpan snapshot kode unit — sinkronkan agar tetap konsisten
        await db.usages.update_many({"unit_id": id}, {"$set": {"unit_code": code}})
    await db.units.update_one({"id": id}, {"$set": updates})
    await write_audit(user, "units", "update", id, f"Ubah unit {unit['code']}")
    updated = await db.units.find_one({"id": id}, {"_id": 0})
    return Unit(**aware_doc(updated))


@router.delete("/units/{id}")
async def delete_unit(id: str, user: dict = Depends(require_admin)) -> dict:
    unit = await db.units.find_one({"id": id})
    if not unit:
        raise HTTPException(status_code=404, detail="Unit tidak ditemukan.")
    used = await db.usages.count_documents({"unit_id": id})
    if used:
        raise HTTPException(
            status_code=400,
            detail=f"Unit {unit['code']} sudah memiliki riwayat transaksi dan tidak dapat dihapus. Nonaktifkan saja.",
        )
    await db.units.delete_one({"id": id})
    await write_audit(user, "units", "delete", id, f"Hapus unit {unit['code']}")
    return {"ok": True}
