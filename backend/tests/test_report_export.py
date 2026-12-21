from datetime import date
from io import BytesIO

from openpyxl import Workbook, load_workbook
import pytest

import routers.dashboard as dashboard
from models.app import OilTotal, RecapRow, UsageCreate, UsageRecap
from routers.reports import UNIT_CHART_COLORS, _build_usage_workbook


def test_usage_workbook_separates_oils_and_includes_charts():
    recap = UsageRecap(
        rows=[
            RecapRow(
                id="row-a",
                date="2026-12-01",
                unit_id="unit-1",
                unit_code="Unit 1",
                oil_type_id="oil-a",
                oil_type_name="Oli A",
                quantity=3,
                reason="Pemeliharaan",
            ),
            RecapRow(
                id="row-b",
                date="2026-12-02",
                unit_id="unit-2",
                unit_code="Unit 2",
                oil_type_id="oil-b",
                oil_type_name="Oli B",
                quantity=5,
                reason="Pemeliharaan",
            ),
        ],
        totals=[
            OilTotal(oil_type_id="oil-a", name="Oli A", color="#008000", total=3),
            OilTotal(oil_type_id="oil-b", name="Oli B", color="#0000ff", total=5),
        ],
        grand_total=8,
    )
    workbook = Workbook()

    _build_usage_workbook(workbook, recap, "2026-12-01", "2026-12-31")

    assert workbook.sheetnames == ["Rekap Semua Oli", "Oli A", "Oli B"]
    assert all(sheet._charts for sheet in workbook.worksheets)
    assert workbook["Oli A"]["A4"].value == "Tanggal"
    assert workbook["Oli A"]["A5"].value == "2026-12-01"
    assert workbook["Rekap Semua Oli"]["A4"].value == "Jenis Oli"
    unit_chart = workbook["Oli A"]._charts[0]
    assert unit_chart.title is None
    assert unit_chart.legend is None
    assert unit_chart.varyColors
    assert unit_chart.dLbls.showVal
    assert unit_chart.series[0].data_points[0].spPr.solidFill.srgbClr == UNIT_CHART_COLORS[0]

    exported_file = BytesIO()
    workbook.save(exported_file)
    exported_file.seek(0)
    exported_unit_chart = load_workbook(exported_file)["Oli A"]._charts[0]
    assert exported_unit_chart.title is None
    assert exported_unit_chart.legend is None
    assert exported_unit_chart.dLbls.showVal
    assert exported_unit_chart.series[0].data_points[0].spPr.solidFill.srgbClr == UNIT_CHART_COLORS[0]


class _Cursor:
    def __init__(self, rows):
        self.rows = rows

    def sort(self, *_):
        return self

    async def to_list(self, _):
        return self.rows


class _Collection:
    def __init__(self, rows):
        self.rows = rows

    def find(self, *_):
        return _Cursor(self.rows)

    def aggregate(self, pipeline):
        match = pipeline[0]["$match"]
        totals = {}
        for row in self.rows:
            if row["status"] != match["status"] or not (
                match["date"]["$gte"] <= row["date"] <= match["date"]["$lte"]
            ):
                continue
            if match.get("unit_id") and row["unit_id"] != match["unit_id"]:
                continue
            if match.get("oil_type_id") and row["oil_type_id"] != match["oil_type_id"]:
                continue
            key = row["oil_type_id"], row["unit_id"]
            totals[key] = totals.get(key, 0) + row["quantity"]
        return _Cursor(
            [{"_id": {"oil": oil_id, "unit": unit_id}, "total": total} for (oil_id, unit_id), total in totals.items()]
        )


class _EvaluationDb:
    units = _Collection([{"id": "unit-1", "code": "Unit 1"}, {"id": "unit-2", "code": "Unit 2"}])
    oil_types = _Collection(
        [
            {"id": "oil-a", "name": "Oli A", "color": "#008000", "sort_order": 1},
            {"id": "oil-b", "name": "Oli B", "color": "#0000ff", "sort_order": 2},
        ]
    )
    usages = _Collection(
        [
            {
                "status": "aktif",
                "date": "2026-12-01",
                "unit_id": "unit-1",
                "oil_type_id": "oil-a",
                "quantity": 4,
            },
            {
                "status": "aktif",
                "date": "2026-12-01",
                "unit_id": "unit-2",
                "oil_type_id": "oil-a",
                "quantity": 9,
            },
            {
                "status": "aktif",
                "date": "2026-12-02",
                "unit_id": "unit-1",
                "oil_type_id": "oil-b",
                "quantity": 1,
            },
        ]
    )


@pytest.mark.asyncio
async def test_evaluation_filters_and_reports_oil_for_highest_and_lowest(monkeypatch):
    monkeypatch.setattr(dashboard, "db", _EvaluationDb())

    result = await dashboard.evaluation(date(2026, 12, 1), date(2026, 12, 31))
    assert (result.highest.unit_code, result.highest.oil_type_name) == ("Unit 2", "Oli A")
    assert (result.lowest.unit_code, result.lowest.oil_type_name) == ("Unit 1", "Oli B")

    filtered = await dashboard.evaluation(date(2026, 12, 1), date(2026, 12, 31), "unit-1", "oil-b")
    assert filtered.grand_total == 1
    assert filtered.highest.oil_type_name == filtered.lowest.oil_type_name == "Oli B"


def test_usage_request_does_not_require_week_number():
    usage = UsageCreate(
        date="2026-12-21",
        unit_id="unit-1",
        oil_type_id="oil-a",
        quantity=1,
        reason="Pemeliharaan",
    )
    assert "week_no" not in usage.model_dump()
