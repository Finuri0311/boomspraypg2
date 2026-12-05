"""Laporan: rekap penggunaan mingguan, rekap sisa stok, riwayat transaksi, export Excel."""

import io
import re

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font

from lib.auth import get_current_user
from lib.db import db
from lib.stock import aware_doc, merged_history, month_bounds, month_label, oil_types_computed
from models.app import (
    HistoryPage,
    OilTotal,
    RecapRow,
    StockRecap,
    StockRecapRow,
    UsageRecap,
)

router = APIRouter(dependencies=[Depends(get_current_user)])


# ------------------------------------------------------------------ rekap penggunaan
async def build_usage_recap(
    year: int, month: int, week: int | None, unit_id: str | None, oil_type_id: str | None
) -> UsageRecap:
    start, end = month_bounds(year, month)
    query: dict = {"status": "aktif", "date": {"$gte": start, "$lte": end}}
    if week:
        query["week_no"] = week
    if unit_id:
        query["unit_id"] = unit_id
    if oil_type_id:
        query["oil_type_id"] = oil_type_id
    docs = await db.usages.find(query, {"_id": 0}).sort([("date", 1), ("created_at", 1)]).to_list(5000)
    rows = [RecapRow(**aware_doc(d)) for d in docs]
    oils = await db.oil_types.find({}, {"_id": 0}).sort("sort_order", 1).to_list(20)
    totals = [
        OilTotal(
            oil_type_id=o["id"],
            name=o["name"],
            color=o["color"],
            total=round(sum(r.quantity for r in rows if r.oil_type_id == o["id"]), 3),
        )
        for o in oils
    ]
    grand = round(sum(r.quantity for r in rows), 3)
    return UsageRecap(rows=rows, totals=totals, grand_total=grand)


@router.get("/reports/usage-recap", response_model=UsageRecap)
async def usage_recap(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    week: int | None = Query(default=None, ge=1, le=5),
    unit_id: str | None = None,
    oil_type_id: str | None = None,
) -> UsageRecap:
    return await build_usage_recap(year, month, week, unit_id, oil_type_id)


# ------------------------------------------------------------------ rekap sisa stok
async def build_stock_recap(as_of: str | None) -> StockRecap:
    oils = await oil_types_computed(as_of=as_of)
    rows = [
        StockRecapRow(
            oil_type_id=o["id"],
            name=o["name"],
            color=o["color"],
            initial_stock=o["initial_stock"],
            additions=o["total_additions"],
            usages=o["total_usages"],
            remaining=o["current_stock"],
            min_stock=o["min_stock"],
            status=o["status"],
        )
        for o in oils
    ]
    return StockRecap(as_of=as_of, rows=rows)


@router.get("/reports/stock-recap", response_model=StockRecap)
async def stock_recap(as_of: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")) -> StockRecap:
    return await build_stock_recap(as_of)


# ------------------------------------------------------------------ riwayat transaksi
@router.get("/reports/history", response_model=HistoryPage)
async def history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=100),
    q: str | None = None,
    tx_type: str | None = None,
    oil_type_id: str | None = None,
    unit_id: str | None = None,
    status: str | None = None,
) -> HistoryPage:
    base: dict = {}
    if q and q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        base["$or"] = [
            {"note": rx},
            {"reason": rx},
            {"oil_type_name": rx},
            {"unit_code": rx},
            {"admin_name": rx},
            {"source": rx},
            {"id": {"$regex": re.escape(q.strip()), "$options": "i"}},
        ]
    if oil_type_id:
        base["oil_type_id"] = oil_type_id
    if status:
        base["status"] = status
    add_query = dict(base)
    use_query = dict(base)
    if unit_id:
        use_query["unit_id"] = unit_id
    if tx_type == "penambahan":
        use_query = None
    elif tx_type == "pengeluaran":
        add_query = None
    items = await merged_history(add_query, use_query)
    total = len(items)
    start_idx = (page - 1) * page_size
    page_items = [HistoryItem(**d) for d in items[start_idx : start_idx + page_size]]
    return HistoryPage(items=page_items, total=total, page=page, page_size=page_size)


# ------------------------------------------------------------------ export Excel
def _workbook_response(wb: Workbook, filename: str) -> StreamingResponse:
    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/reports/export.xlsx")
async def export_xlsx(
    report_type: str = Query(default="usage", alias="type", pattern="^(usage|stock)$"),
    year: int = Query(default=None, ge=2000, le=2100),
    month: int = Query(default=None, ge=1, le=12),
    week: int | None = Query(default=None, ge=1, le=5),
    unit_id: str | None = None,
    oil_type_id: str | None = None,
    as_of: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    user: dict = Depends(get_current_user),
):
    wb = Workbook()

    if report_type == "stock":
        recap = await build_stock_recap(as_of)
        ws = wb.active
        ws.title = "Rekap Stok"
        ws.append(["SISTEM MONITORING OLI MESIN BOOM SPRAYER"])
        ws.append(["REKAP SISA STOK" + (f" — Per Tanggal {recap.as_of}" if recap.as_of else " — Per Hari Ini")])
        ws.append([])
        ws.append(["Jenis Oli", "Stok Awal (L)", "Penambahan (L)", "Pengeluaran (L)", "Sisa Stok (L)", "Batas Minimum (L)", "Status"])
        for cell in ws[4]:
            cell.font = Font(bold=True)
        for row in recap.rows:
            ws.append([row.name, row.initial_stock, row.additions, row.usages, row.remaining, row.min_stock, row.status])
        widths = [26, 14, 14, 16, 14, 18, 12]
        for idx, width in enumerate(widths, start=1):
            ws.column_dimensions[ws.cell(row=4, column=idx).column_letter].width = width
        return _workbook_response(wb, f"rekap-stok-{recap.as_of or 'kini'}.xlsx")

    if year is None or month is None:
        from lib.dates import today_iso

        year, month = int(today_iso()[:4]), int(today_iso()[5:7])
    recap = await build_usage_recap(year, month, week, unit_id, oil_type_id)
    ws = wb.active
    ws.title = "Rekap Penggunaan"
    ws.append(["SISTEM MONITORING OLI MESIN BOOM SPRAYER"])
    period = f"Periode: {month_label(year, month)}" + (f" — {week}" if week else " — Keseluruhan Bulan")
    ws.append([f"REKAPITULASI PENGGUNAAN OLI — {period}"])
    ws.append([])
    ws.append(["Minggu", "Tanggal", "Unit", "Jenis Oli", "Jumlah (Liter)", "Keterangan"])
    for cell in ws[4]:
        cell.font = Font(bold=True)
    for row in recap.rows:
        ws.append([f"Minggu {row.week_no}", row.date, row.unit_code, row.oil_type_name, row.quantity, row.reason])
    ws.append([])
    ws.append(["Total per Jenis Oli"])
    ws.append(["Jenis Oli", "Jumlah (Liter)"])
    ws.cell(row=ws.max_row, column=1).font = Font(bold=True)
    ws.cell(row=ws.max_row, column=2).font = Font(bold=True)
    for total in recap.totals:
        ws.append([total.name, total.total])
    ws.append(["TOTAL KESELURUHAN", recap.grand_total])
    ws.cell(row=ws.max_row, column=1).font = Font(bold=True)
    ws.cell(row=ws.max_row, column=2).font = Font(bold=True)
    for idx, width in enumerate([18, 14, 12, 18, 16, 44], start=1):
        ws.column_dimensions[ws.cell(row=4, column=idx).column_letter].width = width
    return _workbook_response(wb, f"rekap-penggunaan-{year}-{month:02d}.xlsx")
