"""Pydantic v2 models for the whole API.

Every response model here has a hand-written TS mirror in
frontend/src/lib/types.ts — keep the two in sync in the same edit.
"""

from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field


def new_id() -> str:
    return str(uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


DATE_PATTERN = r"^\d{4}-\d{2}-\d{2}$"


# ---------------------------------------------------------------- users / auth
class User(BaseModel):
    id: str = Field(default_factory=new_id)
    username: str
    name: str
    role: Literal["admin", "supervisor"] = "supervisor"
    active: bool = True
    created_at: datetime = Field(default_factory=utc_now)


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=5, max_length=100)
    role: Literal["admin", "supervisor"] = "supervisor"


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    role: Literal["admin", "supervisor"] | None = None
    active: bool | None = None
    password: str | None = Field(default=None, min_length=5, max_length=100)


class LoginRequest(BaseModel):
    username: str
    password: str


# ---------------------------------------------------------------- oil types
class OilType(BaseModel):
    id: str = Field(default_factory=new_id)
    code: str
    name: str
    color: str = "#15803D"
    initial_stock: float = 0
    min_stock: float = 0
    sort_order: int = 0
    created_at: datetime = Field(default_factory=utc_now)


class OilTypeComputed(OilType):
    total_additions: float = 0
    total_usages: float = 0
    current_stock: float = 0
    status: Literal["aman", "menipis", "habis"] = "aman"


class OilTypeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    initial_stock: float | None = Field(default=None, ge=0)
    min_stock: float | None = Field(default=None, ge=0)


# ---------------------------------------------------------------- units
class Unit(BaseModel):
    id: str = Field(default_factory=new_id)
    code: str
    active: bool = True
    sort_order: int = 0
    created_at: datetime = Field(default_factory=utc_now)


class UnitCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)


class UnitUpdate(BaseModel):
    code: str | None = Field(default=None, min_length=2, max_length=40)
    active: bool | None = None


# ---------------------------------------------------------------- additions (penambahan stok)
class Addition(BaseModel):
    id: str = Field(default_factory=new_id)
    date: str = Field(pattern=DATE_PATTERN)
    oil_type_id: str
    oil_type_name: str = ""
    quantity: float = Field(gt=0)
    source: str = ""
    note: str = ""
    status: Literal["aktif", "dibatalkan"] = "aktif"
    revised: bool = False
    admin_id: str = ""
    admin_name: str = ""
    created_at: datetime = Field(default_factory=utc_now)


class AdditionCreate(BaseModel):
    date: str = Field(pattern=DATE_PATTERN)
    oil_type_id: str
    quantity: float = Field(gt=0)
    source: str = Field(default="", max_length=160)
    note: str = Field(default="", max_length=300)


class AdditionUpdate(BaseModel):
    date: str | None = Field(default=None, pattern=DATE_PATTERN)
    oil_type_id: str | None = None
    quantity: float | None = Field(default=None, gt=0)
    source: str | None = Field(default=None, max_length=160)
    note: str | None = Field(default=None, max_length=300)


# ---------------------------------------------------------------- usages (pengeluaran oli)
class Usage(BaseModel):
    id: str = Field(default_factory=new_id)
    date: str = Field(pattern=DATE_PATTERN)
    week_no: int = Field(ge=1, le=5)
    unit_id: str
    unit_code: str = ""
    oil_type_id: str
    oil_type_name: str = ""
    quantity: float = Field(gt=0)
    reason: str = ""
    status: Literal["aktif", "dibatalkan"] = "aktif"
    revised: bool = False
    admin_id: str = ""
    admin_name: str = ""
    created_at: datetime = Field(default_factory=utc_now)


class UsageCreate(BaseModel):
    date: str = Field(pattern=DATE_PATTERN)
    week_no: int = Field(ge=1, le=5)
    unit_id: str
    oil_type_id: str
    quantity: float = Field(gt=0)
    reason: str = Field(min_length=3, max_length=300)


class UsageUpdate(BaseModel):
    date: str | None = Field(default=None, pattern=DATE_PATTERN)
    week_no: int | None = Field(default=None, ge=1, le=5)
    unit_id: str | None = None
    oil_type_id: str | None = None
    quantity: float | None = Field(default=None, gt=0)
    reason: str | None = Field(default=None, min_length=3, max_length=300)


# ---------------------------------------------------------------- shared views
class HistoryItem(BaseModel):
    id: str
    tx_type: Literal["penambahan", "pengeluaran"]
    date: str
    week_no: int | None = None
    oil_type_id: str = ""
    oil_type_name: str = ""
    quantity: float = 0
    unit_id: str | None = None
    unit_code: str | None = None
    note: str = ""
    status: Literal["aktif", "dibatalkan"] = "aktif"
    revised: bool = False
    admin_name: str = ""
    created_at: datetime


class OilTotal(BaseModel):
    oil_type_id: str
    name: str
    color: str
    total: float


class DashboardData(BaseModel):
    oils: list[OilTypeComputed]
    month_label: str
    month_usage_total: float
    month_addition_total: float
    oil_month_usage: list[OilTotal]
    recent: list[HistoryItem]


class EvaluationRow(BaseModel):
    unit_id: str
    unit_code: str
    total: float


class EvaluationOil(BaseModel):
    oil_type_id: str
    name: str
    color: str
    total: float
    rows: list[EvaluationRow]


class EvaluationData(BaseModel):
    year: int
    month: int
    week: int | None
    oils: list[EvaluationOil]
    highest: EvaluationRow | None
    lowest: EvaluationRow | None
    grand_total: float


class RecapRow(BaseModel):
    id: str
    date: str
    week_no: int
    unit_id: str
    unit_code: str = ""
    oil_type_id: str
    oil_type_name: str = ""
    quantity: float
    reason: str = ""
    admin_name: str = ""


class UsageRecap(BaseModel):
    rows: list[RecapRow]
    totals: list[OilTotal]
    grand_total: float


class StockRecapRow(BaseModel):
    oil_type_id: str
    name: str
    color: str
    initial_stock: float
    additions: float
    usages: float
    remaining: float
    min_stock: float
    status: Literal["aman", "menipis", "habis"]


class StockRecap(BaseModel):
    as_of: str | None
    rows: list[StockRecapRow]


class HistoryPage(BaseModel):
    items: list[HistoryItem]
    total: int
    page: int
    page_size: int
