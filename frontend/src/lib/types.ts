// Hand-written mirror of the Pydantic models in backend/models/app.py — nothing infers across
// the HTTP boundary. Keep the two in sync in the same edit.

export type OilStatus = "aman" | "menipis" | "habis";
export type UserRole = "admin" | "supervisor";
export type TxStatus = "aktif" | "dibatalkan";
export type TxType = "penambahan" | "pengeluaran";

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  active: boolean;
  created_at: string;
}

export interface OilType {
  id: string;
  code: string;
  name: string;
  color: string;
  initial_stock: number;
  min_stock: number;
  sort_order: number;
  created_at: string;
  total_additions: number;
  total_usages: number;
  current_stock: number;
  status: OilStatus;
}

export interface Unit {
  id: string;
  code: string;
  active: boolean;
  sort_order: number;
  created_at: string;
}

export interface Addition {
  id: string;
  date: string;
  oil_type_id: string;
  oil_type_name: string;
  quantity: number;
  source: string;
  note: string;
  status: TxStatus;
  revised: boolean;
  admin_id: string;
  admin_name: string;
  created_at: string;
}

export interface Usage {
  id: string;
  date: string;
  unit_id: string;
  unit_code: string;
  oil_type_id: string;
  oil_type_name: string;
  quantity: number;
  reason: string;
  status: TxStatus;
  revised: boolean;
  admin_id: string;
  admin_name: string;
  created_at: string;
}

export interface HistoryItem {
  id: string;
  tx_type: TxType;
  date: string;
  week_no: number | null;
  oil_type_id: string;
  oil_type_name: string;
  quantity: number;
  unit_id: string | null;
  unit_code: string | null;
  note: string;
  status: TxStatus;
  revised: boolean;
  admin_name: string;
  created_at: string;
}

export interface OilTotal {
  oil_type_id: string;
  name: string;
  color: string;
  total: number;
}

export interface DashboardData {
  oils: OilType[];
  month_label: string;
  month_usage_total: number;
  month_addition_total: number;
  oil_month_usage: OilTotal[];
  recent: HistoryItem[];
}

export interface EvaluationRow {
  unit_id: string;
  unit_code: string;
  total: number;
  oil_type_id?: string | null;
  oil_type_name?: string | null;
}

export interface EvaluationOil {
  oil_type_id: string;
  name: string;
  color: string;
  total: number;
  rows: EvaluationRow[];
}

export interface EvaluationData {
  start_date: string;
  end_date: string;
  oils: EvaluationOil[];
  highest: EvaluationRow | null;
  lowest: EvaluationRow | null;
  grand_total: number;
}

export interface RecapRow {
  id: string;
  date: string;
  unit_id: string;
  unit_code: string;
  oil_type_id: string;
  oil_type_name: string;
  quantity: number;
  reason: string;
  admin_name: string;
}

export interface UsageRecap {
  rows: RecapRow[];
  totals: OilTotal[];
  grand_total: number;
}

export interface StockRecapRow {
  oil_type_id: string;
  name: string;
  color: string;
  initial_stock: number;
  additions: number;
  usages: number;
  remaining: number;
  min_stock: number;
  status: OilStatus;
}

export interface StockRecap {
  as_of: string | null;
  rows: StockRecapRow[];
}

export interface HistoryPage {
  items: HistoryItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface TodayResponse {
  date: string;
}
