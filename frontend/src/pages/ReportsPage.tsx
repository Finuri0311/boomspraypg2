import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, FileSpreadsheet, Printer, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "@/lib/recharts";
import { toast } from "sonner";
import { apiDownload, apiGet } from "@/lib/api";
import { formatApiError, formatDate, formatDateTime, formatLiter, formatNumber } from "@/lib/format";
import type { HistoryPage, OilType, StockRecap, TodayResponse, Unit, UsageRecap } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import FilterSelect from "@/components/FilterSelect";
import { DataError, DataSkeleton, EmptyState } from "@/components/States";
import { TxStatusBadge, TxTypeBadge } from "@/components/Badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Laporan" subtitle="Rekapitulasi penggunaan, rekap sisa stok, dan riwayat transaksi" />
      <Tabs defaultValue="recap">
        <TabsList className="h-11 print:hidden">
          <TabsTrigger value="recap" className="text-base" data-testid="reports-tab-recap">
            Rekap Penggunaan
          </TabsTrigger>
          <TabsTrigger value="stock" className="text-base" data-testid="reports-tab-stock">
            Rekap Sisa Stok
          </TabsTrigger>
          <TabsTrigger value="history" className="text-base" data-testid="reports-tab-history">
            Riwayat Transaksi
          </TabsTrigger>
        </TabsList>
        <TabsContent value="recap" className="mt-4">
          <UsageRecapTab />
        </TabsContent>
        <TabsContent value="stock" className="mt-4">
          <StockRecapTab />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <HistoryTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function useServerDate() {
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayResponse>("/today") });
  return today.data?.date;
}

function useDateRangeDefaults() {
  const serverDate = useServerDate();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  useEffect(() => {
    if (!serverDate) return;
    setStartDate((current) => current || `${serverDate.slice(0, 7)}-01`);
    setEndDate((current) => current || serverDate);
  }, [serverDate]);
  return { startDate, setStartDate, endDate, setEndDate };
}

function useOilUnitOptions() {
  const oils = useQuery({ queryKey: ["oil-types"], queryFn: () => apiGet<OilType[]>("/oil-types") });
  const units = useQuery({ queryKey: ["units"], queryFn: () => apiGet<Unit[]>("/units") });
  return {
    oilOptions: [
      { value: "all", label: "Semua Jenis Oli" },
      ...(oils.data ?? []).map((oil) => ({ value: oil.id, label: oil.name })),
    ],
    unitOptions: [
      { value: "all", label: "Semua Unit" },
      ...(units.data ?? []).map((unit) => ({ value: unit.id, label: unit.code })),
    ],
  };
}

function PrintHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-4 hidden border-b border-slate-300 pb-3 print:block" data-testid="print-header">
      <p className="text-lg font-bold text-slate-900">SISTEM MONITORING OLI MESIN BOOM SPRAYER</p>
      <p className="text-base font-semibold text-slate-800">{title}</p>
      <p className="text-sm text-slate-600">
        {subtitle} — Dicetak: {formatDateTime(new Date().toISOString())}
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ rekap penggunaan
function UsageRecapTab() {
  const { startDate, setStartDate, endDate, setEndDate } = useDateRangeDefaults();
  const { oilOptions, unitOptions } = useOilUnitOptions();
  const [unitId, setUnitId] = useState("all");
  const [oilId, setOilId] = useState("all");

  const ready = Boolean(startDate && endDate && startDate <= endDate);
  const recap = useQuery({
    queryKey: ["recap", startDate, endDate, unitId, oilId],
    enabled: ready,
    queryFn: () => {
      const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
      if (unitId !== "all") params.set("unit_id", unitId);
      if (oilId !== "all") params.set("oil_type_id", oilId);
      return apiGet<UsageRecap>(`/reports/usage-recap?${params.toString()}`);
    },
  });

  const periodLabel = `${formatDate(startDate)} - ${formatDate(endDate)}`;

  const download = useMutation({
    mutationFn: async () => {
      const params = new URLSearchParams({ type: "usage", start_date: startDate, end_date: endDate });
      if (unitId !== "all") params.set("unit_id", unitId);
      if (oilId !== "all") params.set("oil_type_id", oilId);
      await apiDownload(`/reports/export.xlsx?${params.toString()}`, `rekap-penggunaan-${startDate}-sampai-${endDate}.xlsx`);
    },
    onSuccess: () => toast.success("File Excel berhasil diunduh"),
    onError: (error) => toast.error("Gagal mengunduh", { description: formatApiError(error) }),
  });

  return (
    <div className="space-y-4">
      <PrintHeader title="Rekapitulasi Penggunaan Oli" subtitle={`Periode: ${periodLabel}`} />
      <Card className="border-slate-200 print:hidden">
        <CardContent className="flex flex-wrap items-end gap-3 py-4" data-testid="recap-usage-filters">
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Dari Tanggal</Label>
            <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-11 text-base" data-testid="filter-start-date" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Sampai Tanggal</Label>
            <Input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-11 text-base" data-testid="filter-end-date" />
          </div>
          <FilterSelect label="Unit" value={unitId} onChange={setUnitId} options={unitOptions} testid="filter-unit" />
          <FilterSelect label="Jenis Oli" value={oilId} onChange={setOilId} options={oilOptions} testid="filter-oil" />
          <Button variant="outline" size="lg" className="gap-2" onClick={() => download.mutate()} disabled={download.isPending} data-testid="export-excel-button">
            <FileSpreadsheet className="h-5 w-5" />
            Export Excel
          </Button>
          <Button variant="outline" size="lg" className="gap-2" onClick={() => window.print()} data-testid="print-report-button">
            <Printer className="h-5 w-5" />
            Export PDF
          </Button>
        </CardContent>
      </Card>

      {!startDate || !endDate ? (
        <EmptyState message="Pilih tanggal mulai dan tanggal akhir untuk menampilkan laporan." />
      ) : startDate > endDate ? (
        <EmptyState message="Tanggal mulai tidak boleh melewati tanggal akhir." />
      ) : recap.isPending ? (
        <DataSkeleton className="h-72" />
      ) : recap.isError || !recap.data ? (
        <DataError />
      ) : (
        <Card className="border-slate-200">
          <CardContent className="pt-6">
            {recap.data.rows.length === 0 ? (
              <EmptyState message="Belum ada data penggunaan pada periode ini" />
            ) : (
              <div className="space-y-4">
                <Table className="table-green" data-testid="recap-usage-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Jenis Oli</TableHead>
                      <TableHead>Jumlah</TableHead>
                      <TableHead>Keterangan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recap.data.rows.map((row) => (
                      <TableRow key={row.id} data-testid={`recap-usage-row-${row.id}`}>
                        <TableCell className="whitespace-nowrap">{formatDate(row.date)}</TableCell>
                        <TableCell className="font-semibold">{row.unit_code}</TableCell>
                        <TableCell>{row.oil_type_name}</TableCell>
                        <TableCell className="font-semibold">{formatLiter(row.quantity)}</TableCell>
                        <TableCell className="max-w-64 truncate" title={row.reason}>
                          {row.reason}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4" data-testid="recap-usage-totals">
                  <p className="text-base font-bold text-emerald-900">Total Penggunaan per Jenis Oli</p>
                  <ul className="mt-2 space-y-1 text-base text-slate-800">
                    {recap.data.totals.map((total) => (
                      <li key={total.oil_type_id} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: total.color }} />
                        {total.name}: <strong>{formatLiter(total.total)}</strong>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 border-t border-emerald-200 pt-2 text-base font-bold text-emerald-900">
                    Total Keseluruhan: {formatLiter(recap.data.grand_total)}
                  </p>
                </div>
                <UsageRecapCharts recap={recap.data} />
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function UsageRecapCharts({ recap }: { recap: UsageRecap }) {
  const charts = recap.totals
    .filter((oil) => oil.total > 0)
    .map((oil) => {
      const byUnit = new Map<string, number>();
      recap.rows
        .filter((row) => row.oil_type_id === oil.oil_type_id)
        .forEach((row) => byUnit.set(row.unit_code, (byUnit.get(row.unit_code) ?? 0) + row.quantity));
      return {
        oil,
        rows: [...byUnit].map(([unit, liter]) => ({ unit, liter })),
      };
    });

  if (charts.length === 0) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="recap-usage-charts">
      {charts.map(({ oil, rows }) => (
        <Card key={oil.oil_type_id} className="break-inside-avoid border-slate-200">
          <CardContent className="pt-5">
            <h3 className="mb-2 font-semibold text-slate-800">{oil.name} — Penggunaan per Unit</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} margin={{ top: 8, right: 12, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="unit" tick={{ fontSize: 12, fill: "#334155" }} stroke="#94A3B8" />
                  <YAxis
                    tick={{ fontSize: 12, fill: "#334155" }}
                    stroke="#94A3B8"
                    tickFormatter={(value: number) => `${value} L`}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value: number) => [`${formatNumber(value)} Liter`, "Penggunaan"]}
                    cursor={{ fill: "#F1F5F9" }}
                    contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0" }}
                  />
                  <Bar dataKey="liter" name={oil.name} fill={oil.color} radius={[4, 4, 0, 0]} maxBarSize={64} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ rekap sisa stok
function StockRecapTab() {
  const serverDate = useServerDate();
  const [asOf, setAsOf] = useState("");
  useEffect(() => {
    if (serverDate) setAsOf((current) => current || serverDate);
  }, [serverDate]);

  const recap = useQuery({
    queryKey: ["stock-recap", asOf],
    enabled: Boolean(asOf),
    queryFn: () => apiGet<StockRecap>(`/reports/stock-recap?as_of=${asOf}`),
  });

  const download = useMutation({
    mutationFn: () => apiDownload(`/reports/export.xlsx?type=stock&as_of=${asOf}`, `rekap-stok-${asOf}.xlsx`),
    onSuccess: () => toast.success("File Excel berhasil diunduh"),
    onError: (error) => toast.error("Gagal mengunduh", { description: formatApiError(error) }),
  });

  return (
    <div className="space-y-4">
      <PrintHeader
        title="Rekap Sisa Stok Oli"
        subtitle={asOf ? `Per Tanggal ${formatDate(asOf)}` : ""}
      />
      <Card className="border-slate-200 print:hidden">
        <CardContent className="flex flex-wrap items-end gap-3 py-4" data-testid="recap-stock-filters">
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Per Tanggal</Label>
            <Input
              type="date"
              value={asOf}
              onChange={(event) => setAsOf(event.target.value)}
              className="h-11 text-base"
              data-testid="recap-stock-asof-input"
            />
          </div>
          <Button variant="outline" size="lg" className="gap-2" onClick={() => download.mutate()} disabled={download.isPending} data-testid="recap-stock-export-button">
            <FileSpreadsheet className="h-5 w-5" />
            Export Excel
          </Button>
          <Button variant="outline" size="lg" className="gap-2" onClick={() => window.print()} data-testid="recap-stock-print-button">
            <Printer className="h-5 w-5" />
            Cetak Laporan
          </Button>
        </CardContent>
      </Card>

      {!asOf || recap.isPending ? (
        <DataSkeleton className="h-56" />
      ) : recap.isError || !recap.data ? (
        <DataError />
      ) : (
        <Card className="border-slate-200">
          <CardContent className="pt-6">
            <Table className="table-green" data-testid="recap-stock-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Jenis Oli</TableHead>
                  <TableHead>Stok Awal</TableHead>
                  <TableHead>Penambahan</TableHead>
                  <TableHead>Pengeluaran</TableHead>
                  <TableHead>Sisa Stok</TableHead>
                  <TableHead>Batas Minimum</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recap.data.rows.map((row) => (
                  <TableRow key={row.oil_type_id} data-testid={`recap-stock-row-${row.name}`}>
                    <TableCell className="font-semibold">{row.name}</TableCell>
                    <TableCell>{formatLiter(row.initial_stock)}</TableCell>
                    <TableCell>{formatLiter(row.additions)}</TableCell>
                    <TableCell>{formatLiter(row.usages)}</TableCell>
                    <TableCell className="text-lg font-bold text-slate-900">{formatLiter(row.remaining)}</TableCell>
                    <TableCell>{formatLiter(row.min_stock)}</TableCell>
                    <TableCell>
                      <span
                        className={`text-sm font-semibold ${row.status === "habis" ? "text-red-700" : row.status === "menipis" ? "text-amber-700" : "text-emerald-700"}`}
                      >
                        {row.status === "habis" ? "Stok Habis" : row.status === "menipis" ? "Stok Menipis" : "Stok Aman"}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ riwayat transaksi
const PAGE_SIZE = 15;

function HistoryTab() {
  const { oilOptions, unitOptions } = useOilUnitOptions();
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [txType, setTxType] = useState("all");
  const [status, setStatus] = useState("all");
  const [oilId, setOilId] = useState("all");
  const [unitId, setUnitId] = useState("all");
  const [page, setPage] = useState(1);

  const history = useQuery({
    queryKey: ["history", applied, txType, status, oilId, unitId, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
      if (applied) params.set("q", applied);
      if (txType !== "all") params.set("tx_type", txType);
      if (status !== "all") params.set("status", status);
      if (oilId !== "all") params.set("oil_type_id", oilId);
      if (unitId !== "all") params.set("unit_id", unitId);
      return apiGet<HistoryPage>(`/reports/history?${params.toString()}`);
    },
  });

  const data = history.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const first = data ? (data.page - 1) * data.page_size + 1 : 0;
  const last = data ? Math.min(data.total, data.page * data.page_size) : 0;

  return (
    <div className="space-y-4">
      <PrintHeader title="Riwayat Transaksi Oli" subtitle="Seluruh penambahan, pengeluaran, dan koreksi" />
      <Card className="border-slate-200 print:hidden">
        <CardContent className="space-y-4 py-4">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setApplied(search.trim());
            }}
            data-testid="history-search-form"
          >
            <div className="min-w-64 flex-1 space-y-1.5">
              <Label htmlFor="history-search" className="text-sm font-semibold text-slate-700">
                Cari (keterangan / unit / oli / admin)
              </Label>
              <Input
                id="history-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-11 text-base"
                placeholder="mis. BSC 05 / penggantian oli"
                data-testid="history-search-input"
              />
            </div>
            <Button type="submit" size="lg" className="gap-2" data-testid="history-search-button">
              <Search className="h-5 w-5" />
              Cari
            </Button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="history-filters">
            <FilterSelect
              label="Jenis Transaksi"
              value={txType}
              onChange={(value) => {
                setTxType(value);
                setPage(1);
              }}
              options={[
                { value: "all", label: "Semua Jenis" },
                { value: "penambahan", label: "Penambahan" },
                { value: "pengeluaran", label: "Pengeluaran" },
              ]}
              testid="history-filter-type"
            />
            <FilterSelect
              label="Status"
              value={status}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={[
                { value: "all", label: "Semua Status" },
                { value: "aktif", label: "Aktif" },
                { value: "dibatalkan", label: "Dibatalkan" },
              ]}
              testid="history-filter-status"
            />
            <FilterSelect
              label="Jenis Oli"
              value={oilId}
              onChange={(value) => {
                setOilId(value);
                setPage(1);
              }}
              options={oilOptions}
              testid="history-filter-oil"
            />
            <FilterSelect
              label="Unit"
              value={unitId}
              onChange={(value) => {
                setUnitId(value);
                setPage(1);
              }}
              options={unitOptions}
              testid="history-filter-unit"
            />
          </div>
        </CardContent>
      </Card>

      {history.isPending ? (
        <DataSkeleton className="h-72" />
      ) : history.isError || !data ? (
        <DataError />
      ) : (
        <Card className="border-slate-200">
          <CardContent className="pt-6">
            {data.items.length === 0 ? (
              <EmptyState message="Belum ada transaksi yang cocok dengan pencarian / filter." />
            ) : (
              <div className="space-y-4">
                <Table className="table-green" data-testid="history-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Jenis Oli</TableHead>
                      <TableHead>Jumlah</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Keterangan</TableHead>
                      <TableHead>Admin</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>ID</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => (
                      <TableRow key={item.id} data-testid={`history-row-${item.id}`}>
                        <TableCell>
                          <TxTypeBadge type={item.tx_type} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{formatDate(item.date)}</TableCell>
                        <TableCell>{item.oil_type_name}</TableCell>
                        <TableCell className="font-semibold">{formatLiter(item.quantity)}</TableCell>
                        <TableCell>{item.unit_code ?? "-"}</TableCell>
                        <TableCell className="max-w-64 truncate" title={item.note}>
                          {item.note || "-"}
                        </TableCell>
                        <TableCell>{item.admin_name}</TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <TxStatusBadge status={item.status} />
                            {item.revised ? (
                              <span className="text-xs font-medium text-amber-700" data-testid="history-revised-hint">
                                (dikoreksi)
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono text-xs text-slate-500" title={item.id}>
                            {item.id.slice(0, 8)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden" data-testid="history-pagination">
                  <p className="text-sm text-slate-600" data-testid="history-pagination-info">
                    Menampilkan {formatNumber(first)}–{formatNumber(last)} dari {formatNumber(data.total)} data
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10"
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                      disabled={page <= 1}
                      data-testid="history-pagination-prev"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Sebelumnya
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10"
                      onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                      disabled={page >= totalPages}
                      data-testid="history-pagination-next"
                    >
                      Berikutnya
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
