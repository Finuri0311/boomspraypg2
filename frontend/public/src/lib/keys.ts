// Kunci query yang terdampak perubahan transaksi — di-invalidasi bersama agar
// dashboard, stok, grafik, rekap, dan riwayat ikut segar setelah simpan.
import type { QueryClient } from "@tanstack/react-query";

const STOCK_AFFECTING_KEYS = [
  "dashboard",
  "oil-types",
  "usages",
  "additions",
  "evaluation",
  "recap",
  "stock-recap",
  "history",
] as const;

export function invalidateStockQueries(queryClient: QueryClient): void {
  for (const key of STOCK_AFFECTING_KEYS) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}
