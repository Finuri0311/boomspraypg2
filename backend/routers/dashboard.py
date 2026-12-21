"""Dashboard, evaluasi rentang tanggal (3 grafik per jenis oli), dan tanggal server."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import get_current_user
from lib.db import db
from lib.dates import today_iso
from lib.stock import (
    merged_history,
    month_label,
    oil_types_computed,
)
from models.app import DashboardData, EvaluationData, EvaluationOil, EvaluationRow, HistoryItem, OilTotal, OilTypeComputed

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("/today")
async def get_today() -> dict:
    return {"date": today_iso()}


@router.get("/dashboard", response_model=DashboardData)
async def dashboard() -> DashboardData:
    oils = await oil_types_computed()
    prefix = today_iso()[:7]
    usage_rows = await db.usages.aggregate(
        [
            {"$match": {"status": "aktif", "date": {"$regex": f"^{prefix}"}}},
            {"$group": {"_id": "$oil_type_id", "total": {"$sum": "$quantity"}}},
        ]
    ).to_list(50)
    add_rows = await db.additions.aggregate(
        [
            {"$match": {"status": "aktif", "date": {"$regex": f"^{prefix}"}}},
            {"$group": {"_id": None, "total": {"$sum": "$quantity"}}},
        ]
    ).to_list(1)
    usage_by_oil = {row["_id"]: row["total"] for row in usage_rows}
    oil_month_usage = [
        OilTotal(oil_type_id=o["id"], name=o["name"], color=o["color"], total=round(usage_by_oil.get(o["id"], 0.0), 3))
        for o in oils
    ]
    recent_docs = await merged_history({}, {})
    recent = [HistoryItem(**d) for d in recent_docs[:8]]
    return DashboardData(
        oils=[OilTypeComputed(**o) for o in oils],
        month_label=month_label(int(prefix[:4]), int(prefix[5:7])),
        month_usage_total=round(sum(usage_by_oil.values()), 3),
        month_addition_total=round(add_rows[0]["total"], 3) if add_rows else 0.0,
        oil_month_usage=oil_month_usage,
        recent=recent,
    )


@router.get("/evaluation", response_model=EvaluationData)
async def evaluation(
    start_date: date = Query(),
    end_date: date = Query(),
    unit_id: str | None = None,
    oil_type_id: str | None = None,
) -> EvaluationData:
    if start_date > end_date:
        raise HTTPException(status_code=422, detail="Tanggal mulai tidak boleh melewati tanggal akhir")
    match: dict = {
        "status": "aktif",
        "date": {"$gte": start_date.isoformat(), "$lte": end_date.isoformat()},
    }
    if unit_id:
        match["unit_id"] = unit_id
    if oil_type_id:
        match["oil_type_id"] = oil_type_id
    units = await db.units.find({}, {"_id": 0}).sort("sort_order", 1).to_list(200)
    unit_codes = {u["id"]: u["code"] for u in units}
    oils = await db.oil_types.find({}, {"_id": 0}).sort("sort_order", 1).to_list(20)
    agg = await db.usages.aggregate(
        [
            {"$match": match},
            {"$group": {"_id": {"oil": "$oil_type_id", "unit": "$unit_id"}, "total": {"$sum": "$quantity"}}},
        ]
    ).to_list(1000)
    per_oil: dict[str, dict[str, float]] = {}
    for row in agg:
        per_oil.setdefault(row["_id"]["oil"], {})[row["_id"]["unit"]] = round(row["total"], 3)
    eval_oils: list[EvaluationOil] = []
    candidates: list[tuple[float, dict, str]] = []
    for oil in oils:
        unit_totals = per_oil.get(oil["id"], {})
        rows = sorted(
            (EvaluationRow(unit_id=uid, unit_code=unit_codes.get(uid, uid), total=total) for uid, total in unit_totals.items() if total > 0),
            key=lambda r: r.total,
            reverse=True,
        )
        eval_oils.append(
            EvaluationOil(
                oil_type_id=oil["id"],
                name=oil["name"],
                color=oil["color"],
                total=round(sum(unit_totals.values()), 3),
                rows=rows,
            )
        )
        candidates.extend((r.total, oil, r.unit_id) for r in rows)
    highest = lowest = None
    if candidates:
        highest_total, highest_oil, highest_unit = max(candidates, key=lambda row: row[0])
        lowest_total, lowest_oil, lowest_unit = min(candidates, key=lambda row: row[0])
        highest = EvaluationRow(
            unit_id=highest_unit,
            unit_code=unit_codes.get(highest_unit, highest_unit),
            total=round(highest_total, 3),
            oil_type_id=highest_oil["id"],
            oil_type_name=highest_oil["name"],
        )
        lowest = EvaluationRow(
            unit_id=lowest_unit,
            unit_code=unit_codes.get(lowest_unit, lowest_unit),
            total=round(lowest_total, 3),
            oil_type_id=lowest_oil["id"],
            oil_type_name=lowest_oil["name"],
        )
    grand = round(sum(total for totals in per_oil.values() for total in totals.values()), 3)
    return EvaluationData(
        start_date=start_date,
        end_date=end_date,
        oils=eval_oils,
        highest=highest,
        lowest=lowest,
        grand_total=grand,
    )
