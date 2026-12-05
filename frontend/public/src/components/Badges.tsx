import { Badge } from "@/components/ui/badge";
import type { OilStatus, TxStatus, TxType } from "@/lib/types";

const STATUS_MAP: Record<OilStatus, { label: string; className: string }> = {
  aman: { label: "Stok Aman", className: "border border-emerald-200 bg-emerald-100 text-emerald-900" },
  menipis: { label: "Stok Menipis", className: "border border-amber-200 bg-amber-100 text-amber-900" },
  habis: { label: "Stok Habis", className: "border border-red-200 bg-red-100 text-red-800" },
};

export function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_MAP[status as OilStatus] ?? STATUS_MAP.aman;
  return (
    <Badge className={`${entry.className} text-xs font-semibold`} data-testid={`stock-status-badge-${status}`}>
      {entry.label}
    </Badge>
  );
}

export function TxTypeBadge({ type }: { type: string }) {
  const isAddition = type === "penambahan";
  return (
    <Badge
      className={`text-xs font-semibold ${isAddition ? "border border-emerald-200 bg-emerald-100 text-emerald-900" : "border border-sky-200 bg-sky-100 text-sky-900"}`}
      data-testid={`tx-type-badge-${type}`}
    >
      {isAddition ? "Penambahan" : "Pengeluaran"}
    </Badge>
  );
}

export function TxStatusBadge({ status }: { status: string }) {
  const isActive = status === "aktif";
  return (
    <Badge
      className={`text-xs font-semibold ${isActive ? "border border-emerald-200 bg-emerald-100 text-emerald-900" : "border border-red-200 bg-red-100 text-red-800"}`}
      data-testid={`tx-status-badge-${status}`}
    >
      {isActive ? "Aktif" : "Dibatalkan"}
    </Badge>
  );
}

export function RevisedBadge() {
  return (
    <Badge className="border border-amber-200 bg-amber-100 text-amber-900 text-xs font-semibold" data-testid="tx-revised-badge">
      Telah Dikoreksi
    </Badge>
  );
}
