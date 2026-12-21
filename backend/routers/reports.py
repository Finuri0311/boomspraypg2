"""Laporan rekap penggunaan, rekap sisa stok, riwayat transaksi, dan export Excel."""

import io
import re
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.series import DataPoint
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.styles import Font

from lib.auth import get_current_user
from lib.db import db
from lib.stock import aware_doc, merged_history, oil_types_computed
from models.app import (
    HistoryPage,
    OilTotal,
    RecapRow,
    StockRecap,
    StockRecapRow,
    UsageRecap,
)

router = APIRouter(dependencies=[Depends(get_current_user)])

UNIT_CHART_COLORS = ["4F81BD", "C0504D", "9BBB59", "8064A2", "4BACC6", "F79646", "95B3D7"]


def _style_usage_chart(chart: BarChart, point_colors: list[str], category_title: str) -> None:
    chart.title = None
    chart.x_axis.title = category_title
    chart.y_axis.title = "Liter"
    chart.legend = None
    chart.varyColors = True
    chart.dLbls = DataLabelList()
    chart.dLbls.showVal = True
    chart.series[0].data_points = [
        DataPoint(idx=index, spPr=GraphicalProperties(solidFill=color.lstrip("#")))
        for index, color in enumerate(point_colors)
    ]


# ------------------------------------------------------------------ rekap penggunaan
async def build_usage_recap(
    start_date: str, end_date: str, unit_id: str | None, oil_type_id: str | None
) -> UsageRecap:
    query: dict = {"status": "aktif", "date": {"$gte": start_date, "$lte": end_date}}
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
        if not oil_type_id or o["id"] == oil_type_id
    ]
    grand = round(sum(r.quantity for r in rows), 3)
    return UsageRecap(rows=rows, totals=totals, grand_total=grand)


@router.get("/reports/usage-recap", response_model=UsageRecap)
async def usage_recap(
    start_date: date = Query(),
    end_date: date = Query(),
    unit_id: str | None = None,
    oil_type_id: str | None = None,
) -> UsageRecap:
    if start_date > end_date:
        raise HTTPException(status_code=422, detail="Tanggal mulai tidak boleh melewati tanggal akhir")
    return await build_usage_recap(start_date.isoformat(), end_date.isoformat(), unit_id, oil_type_id)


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
    start_date: date | None = None,
    end_date: date | None = None,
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

    from lib.dates import today_iso

    today = date.fromisoformat(today_iso())
    start_date = start_date or today.replace(day=1)
    end_date = end_date or today
    if start_date > end_date:
        raise HTTPException(status_code=422, detail="Tanggal mulai tidak boleh melewati tanggal akhir")
    start, end = start_date.isoformat(), end_date.isoformat()
    recap = await build_usage_recap(start, end, unit_id, oil_type_id)
    _build_usage_workbook(wb, recap, start, end)
    return _workbook_response(wb, f"rekap-penggunaan-{start}-sampai-{end}.xlsx")


def _build_usage_workbook(wb: Workbook, recap: UsageRecap, start_date: str, end_date: str) -> None:
    recap_sheet = wb.active
    recap_sheet.title = "Rekap Semua Oli"
    recap_sheet.append(["SISTEM MONITORING OLI MESIN BOOM SPRAYER"])
    recap_sheet.append([f"REKAPITULASI PENGGUNAAN OLI — {start_date} s.d. {end_date}"])
    recap_sheet.append([])
    recap_sheet.append(["Jenis Oli", "Jumlah (Liter)"])
    for cell in recap_sheet[4]:
        cell.font = Font(bold=True)
    for total in recap.totals:
        recap_sheet.append([total.name, total.total])
    recap_sheet.append(["TOTAL KESELURUHAN", recap.grand_total])
    for cell in recap_sheet[recap_sheet.max_row]:
        cell.font = Font(bold=True)
    recap_sheet.column_dimensions["A"].width = 28
    recap_sheet.column_dimensions["B"].width = 18
    recap_sheet.freeze_panes = "A5"
    if recap.totals:
        chart = BarChart()
        chart.type = "col"
        chart.style = 10
        chart.add_data(Reference(recap_sheet, min_col=2, min_row=4, max_row=3 + len(recap.totals)), titles_from_data=True)
        chart.set_categories(Reference(recap_sheet, min_col=1, min_row=5, max_row=4 + len(recap.totals)))
        _style_usage_chart(chart, [oil.color for oil in recap.totals], "Jenis Oli")
        chart.height = 8
        chart.width = 16
        recap_sheet.add_chart(chart, "D4")

    used_titles = {"Rekap Semua Oli"}
    for total in recap.totals:
        title = re.sub(r"[\\/*?:\[\]]", " ", total.name).strip() or "Jenis Oli"
        title = title[:31]
        base_title = title
        suffix = 2
        while title in used_titles:
            ending = f" {suffix}"
            title = f"{base_title[:31 - len(ending)]}{ending}"
            suffix += 1
        used_titles.add(title)
        ws = wb.create_sheet(title)
        ws.append(["SISTEM MONITORING OLI MESIN BOOM SPRAYER"])
        ws.append([f"PENGGUNAAN {total.name.upper()} — {start_date} s.d. {end_date}"])
        ws.append([])
        ws.append(["Tanggal", "Unit", "Jumlah (Liter)", "Keterangan"])
        for cell in ws[4]:
            cell.font = Font(bold=True)
        oil_rows = [row for row in recap.rows if row.oil_type_id == total.oil_type_id]
        usage_by_unit: dict[str, float] = {}
        for row in oil_rows:
            ws.append([row.date, row.unit_code, row.quantity, row.reason])
            usage_by_unit[row.unit_code] = usage_by_unit.get(row.unit_code, 0) + row.quantity
        for idx, width in enumerate([16, 16, 18, 44], start=1):
            ws.column_dimensions[ws.cell(row=4, column=idx).column_letter].width = width
        ws.freeze_panes = "A5"
        ws.auto_filter.ref = f"A4:D{max(ws.max_row, 4)}"
        if usage_by_unit:
            summary_col = 6
            ws.cell(row=4, column=summary_col, value="Unit").font = Font(bold=True)
            ws.cell(row=4, column=summary_col + 1, value="Jumlah (Liter)").font = Font(bold=True)
            for idx, (unit_code, quantity) in enumerate(sorted(usage_by_unit.items()), start=5):
                ws.cell(row=idx, column=summary_col, value=unit_code)
                ws.cell(row=idx, column=summary_col + 1, value=round(quantity, 3))
            chart = BarChart()
            chart.type = "col"
            chart.style = 10
            chart.add_data(
                Reference(ws, min_col=summary_col + 1, min_row=4, max_row=4 + len(usage_by_unit)),
                titles_from_data=True,
            )
            chart.set_categories(
                Reference(ws, min_col=summary_col, min_row=5, max_row=4 + len(usage_by_unit))
            )
            _style_usage_chart(chart, UNIT_CHART_COLORS, "Unit")
            chart.height = 8
            chart.width = 16
            ws.add_chart(chart, "I4")
