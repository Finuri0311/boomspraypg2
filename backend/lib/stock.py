"""Stock math & shared domain helpers.

Sisa stok selalu dihitung dari transaksi tersimpan
(Sisa Stok = Stok Awal + Total Penambahan - Total Pengeluaran),
bukan angka statis di frontend.
"""

import calendar
from datetime import datetime, timezone

from lib.db import db
from models.app import new_id, utc_now

MONTHS_ID = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
]


def aware_doc(doc: dict) -> dict:
    """Motor hands naive datetimes back — normalise to aware UTC on read."""
    return {
        key: (value.replace(tzinfo=timezone.utc) if isinstance(value, datetime) and value.tzinfo is None else value)
        for key, value in doc.items()
    }


def oil_status(initial: float, additions: float, usages: float, min_stock: float) -> tuple[float, str]:
    remaining = round(initial + additions - usages, 3)
    if remaining <= 0:
        return remaining, "habis"
    if remaining <= min_stock:
        return remaining, "menipis"
    return remaining, "aman"


async def stocks_map(as_of: str | None = None) -> dict[str, dict[str, float]]:
    add_match: dict = {"status": "aktif"}
    use_match: dict = {"status": "aktif"}
    if as_of:
        add_match["date"] = {"$lte": as_of}
        use_match["date"] = {"$lte": as_of}
    result: dict[str, dict[str, float]] = {}
    async for row in db.additions.aggregate(
        [{"$match": add_match}, {"$group": {"_id": "$oil_type_id", "total": {"$sum": "$quantity"}}}]
    ):
        result.setdefault(row["_id"], {"additions": 0.0, "usages": 0.0})["additions"] = row["total"]
    async for row in db.usages.aggregate(
        [{"$match": use_match}, {"$group": {"_id": "$oil_type_id", "total": {"$sum": "$quantity"}}}]
    ):
        result.setdefault(row["_id"], {"additions": 0.0, "usages": 0.0})["usages"] = row["total"]
    return result


async def remaining_for(oil_type_id: str) -> float:
    oil = await db.oil_types.find_one({"id": oil_type_id})
    if not oil:
        return 0.0
    stocks = await stocks_map()
    s = stocks.get(oil_type_id, {"additions": 0.0, "usages": 0.0})
    return round(oil["initial_stock"] + s["additions"] - s["usages"], 3)


async def oil_types_computed(as_of: str | None = None) -> list[dict]:
    oils = await db.oil_types.find({}, {"_id": 0}).sort("sort_order", 1).to_list(50)
    stocks = await stocks_map(as_of)
    out = []
    for oil in oils:
        s = stocks.get(oil["id"], {"additions": 0.0, "usages": 0.0})
        remaining, status = oil_status(oil["initial_stock"], s["additions"], s["usages"], oil["min_stock"])
        out.append(
            {**oil, "total_additions": s["additions"], "total_usages": s["usages"], "current_stock": remaining, "status": status}
        )
    return out


def month_bounds(year: int, month: int) -> tuple[str, str]:
    last = calendar.monthrange(year, month)[1]
    return f"{year:04d}-{month:02d}-01", f"{year:04d}-{month:02d}-{last:02d}"


def month_label(year: int, month: int) -> str:
    return f"{MONTHS_ID[month - 1]} {year}"


async def merged_history(add_query: dict | None, use_query: dict | None) -> list[dict]:
    """Merge additions + usages into one transaction timeline (newest first)."""
    items: list[dict] = []
    if add_query is not None:
        async for doc in db.additions.find(add_query, {"_id": 0}):
            doc = aware_doc(doc)
            doc["tx_type"] = "penambahan"
            doc["week_no"] = None
            doc["unit_id"] = None
            doc["unit_code"] = None
            doc.setdefault("note", doc.get("note", ""))
            items.append(doc)
    if use_query is not None:
        async for doc in db.usages.find(use_query, {"_id": 0}):
            doc = aware_doc(doc)
            doc["tx_type"] = "pengeluaran"
            doc["note"] = doc.get("reason", "")
            items.append(doc)
    items.sort(key=lambda x: (x.get("date", ""), x.get("created_at") or datetime.min.replace(tzinfo=timezone.utc)), reverse=True)
    return items


async def write_audit(user: dict, entity: str, action: str, entity_id: str, description: str) -> None:
    await db.audit_logs.insert_one(
        {
            "id": new_id(),
            "entity": entity,
            "action": action,
            "entity_id": entity_id,
            "description": description,
            "admin_id": user.get("id", ""),
            "admin_name": user.get("name", ""),
            "created_at": utc_now(),
        }
    )
