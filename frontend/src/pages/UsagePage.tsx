import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { formatApiError, formatDate, formatLiter, WEEK_OPTIONS } from "@/lib/format";
import { invalidateStockQueries } from "@/lib/keys";
import type { OilType, TodayResponse, Unit, Usage } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import ConfirmDialog from "@/components/ConfirmDialog";
import FilterSelect from "@/components/FilterSelect";
import { DataError, DataSkeleton, EmptyState } from "@/components/States";
import { TxStatusBadge } from "@/components/Badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

interface UsageFields {
  date: string;
  week: string;
  unitId: string;
  oilId: string;
  quantity: string;
  reason: string;
}

export default function UsagePage() {
  const queryClient = useQueryClient();
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayResponse>("/today") });
  const oils = useQuery({ queryKey: ["oil-types"], queryFn: () => apiGet<OilType[]>("/oil-types") });
  const units = useQuery({ queryKey: ["units"], queryFn: () => apiGet<Unit[]>("/units") });

  const [form, setForm] = useState<UsageFields>({ date: "", week: "1", unitId: "", oilId: "", quantity: "", reason: "" });
  const [filters, setFilters] = useState({ dateFrom: "", dateTo: "", oilId: "all", unitId: "all" });
  const [editTarget, setEditTarget] = useState<Usage | null>(null);
  const [voidTarget, setVoidTarget] = useState<Usage | null>(null);

  const serverDate = today.data?.date;
  useEffect(() => {
    if (serverDate) setForm((current) => (current.date ? current : { ...current, date: serverDate }));
  }, [serverDate]);
  const firstUnitId = units.data?.[0]?.id;
  useEffect(() => {
    if (firstUnitId) setForm((current) => (current.unitId ? current : { ...current, unitId: firstUnitId }));
  }, [firstUnitId]);

  const selectedOil = oils.data?.find((oil) => oil.id === form.oilId);
  const quantity = Number(form.quantity);
  const overStock = !!selectedOil && form.quantity !== "" && quantity > selectedOil.current_stock;

  const list = useQuery({
    queryKey: ["usages", filters],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.dateFrom) params.set("date_from", filters.dateFrom);
      if (filters.dateTo) params.set("date_to", filters.dateTo);
      if (filters.oilId !== "all") params.set("oil_type_id", filters.oilId);
      if (filters.unitId !== "all") params.set("unit_id", filters.unitId);
      const qs = params.toString();
      return apiGet<Usage[]>(`/usages${qs ? `?${qs}` : ""}`);
    },
  });

  const create = useMutation({
    mutationFn: () =>
      apiPost<Usage>("/usages", {
        date: form.date,
        week_no: Number(form.week),
        unit_id: form.unitId,
        oil_type_id: form.oilId,
        quantity: quantity,
        reason: form.reason.trim(),
      }),
    onSuccess: () => {
      toast.success("Data pengeluaran berhasil disimpan", { description: "Stok oli otomatis dikurangi." });
      setForm((current) => ({ ...current, quantity: "", reason: "" }));
      invalidateStockQueries(queryClient);
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  const voidTx = useMutation({
    mutationFn: (id: string) => apiDelete<Usage>(`/usages/${id}`),
    onSuccess: () => {
      toast.success("Transaksi berhasil dibatalkan", { description: "Stok oli dikembalikan otomatis." });
      setVoidTarget(null);
      invalidateStockQueries(queryClient);
    },
    onError: (error) => toast.error("Gagal membatalkan", { description: formatApiError(error) }),
  });

  function handleSubmit() {
    if (!form.date || !form.unitId || !form.oilId || form.quantity === "") {
      toast.warning("Lengkapi data", { description: "Tanggal, minggu, unit, jenis oli, dan jumlah wajib diisi." });
      return;
    }
    if (!(quantity > 0)) {
      toast.warning("Jumlah tidak valid", { description: "Jumlah penggunaan harus lebih dari 0 liter." });
      return;
    }
    if (form.reason.trim().length < 3) {
      toast.warning("Keperluan wajib diisi", { description: "Tulis keperluan penggunaan oli (min. 3 karakter)." });
      return;
    }
    if (selectedOil && quantity > selectedOil.current_stock) {
      toast.error("Stok tidak mencukupi", {
        description: `Sisa stok ${selectedOil.name}: ${formatLiter(selectedOil.current_stock)}. Permintaan: ${formatLiter(quantity)}.`,
      });
      return;
    }
    create.mutate();
  }

  const unitOptions = (units.data ?? []).filter((unit) => unit.active);

  return (
    <div className="space-y-6">
      <PageHeader title="Input Pengeluaran Oli" subtitle="Catat permintaan / penggunaan oli per unit boom sprayer" />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="h-fit border-slate-200 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold text-slate-800">Form Pengeluaran Oli</CardTitle>
            <CardDescription>Semua kolom wajib diisi.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                handleSubmit();
              }}
              data-testid="usage-form"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="usage-date" className="text-sm font-semibold text-slate-700">
                    Tanggal
                  </Label>
                  <Input
                    id="usage-date"
                    type="date"
                    value={form.date}
                    onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
                    className="h-11 text-base"
                    data-testid="usage-input-date"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-slate-700">Minggu Ke-</Label>
                  <Select value={form.week} onValueChange={(value: string) => setForm((current) => ({ ...current, week: value }))}>
                    <SelectTrigger className="h-11 w-full text-base" data-testid="usage-select-week">
                      <SelectValue>{(v: string | null) => (v ? `Minggu ${v}` : "Pilih minggu")}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {WEEK_OPTIONS.map((week) => (
                        <SelectItem key={week.value} value={week.value}>
                          {week.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-slate-700">Unit</Label>
                  <Select value={form.unitId} onValueChange={(value: string) => setForm((current) => ({ ...current, unitId: value }))}>
                    <SelectTrigger className="h-11 w-full text-base" data-testid="usage-select-unit">
                      <SelectValue>
                        {(v: string | null) => unitOptions.find((unit) => unit.id === v)?.code ?? "Pilih unit"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {unitOptions.map((unit) => (
                        <SelectItem key={unit.id} value={unit.id}>
                          {unit.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-slate-700">Jenis Oli</Label>
                  <Select value={form.oilId} onValueChange={(value: string) => setForm((current) => ({ ...current, oilId: value }))}>
                    <SelectTrigger className="h-11 w-full text-base" data-testid="usage-select-oil">
                      <SelectValue>
                        {(v: string | null) => oils.data?.find((oil) => oil.id === v)?.name ?? "Pilih jenis oli"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {(oils.data ?? []).map((oil) => (
                        <SelectItem key={oil.id} value={oil.id}>
                          {oil.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="usage-quantity" className="text-sm font-semibold text-slate-700">
                  Jumlah Penggunaan (Liter)
                </Label>
                <Input
                  id="usage-quantity"
                  type="number"
                  min="0"
                  step="0.5"
                  value={form.quantity}
                  onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="usage-input-quantity"
                  required
                />
                {selectedOil ? (
                  <p
                    className={`text-sm font-medium ${overStock ? "text-red-700" : "text-emerald-700"}`}
                    data-testid="usage-stock-hint"
                  >
                    Sisa stok {selectedOil.name}: {formatLiter(selectedOil.current_stock)}
                    {overStock ? " — jumlah melebihi stok tersedia!" : ""}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="usage-reason" className="text-sm font-semibold text-slate-700">
                  Keperluan / Keterangan Penggunaan
                </Label>
                <Textarea
                  id="usage-reason"
                  value={form.reason}
                  onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
                  className="min-h-20 text-base"
                  placeholder="mis. Penggantian oli pada mesin boom sprayer"
                  data-testid="usage-input-reason"
                />
              </div>
              <Button type="submit" size="lg" className="h-12 w-full text-base font-bold" disabled={create.isPending} data-testid="usage-submit-button">
                {create.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Simpan Data"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-slate-200 xl:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold text-slate-800">Riwayat Pengeluaran Oli</CardTitle>
            <CardDescription>Filter berdasarkan tanggal, jenis oli, dan unit.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 print:hidden" data-testid="usage-filters">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Tanggal Dari</Label>
                <Input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="usage-filter-date-from"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Tanggal Sampai</Label>
                <Input
                  type="date"
                  value={filters.dateTo}
                  onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="usage-filter-date-to"
                />
              </div>
              <FilterSelect
                label="Jenis Oli"
                value={filters.oilId}
                onChange={(value) => setFilters((current) => ({ ...current, oilId: value }))}
                options={[
                  { value: "all", label: "Semua Jenis" },
                  ...(oils.data ?? []).map((oil) => ({ value: oil.id, label: oil.name })),
                ]}
                testid="usage-filter-oil"
              />
              <FilterSelect
                label="Unit"
                value={filters.unitId}
                onChange={(value) => setFilters((current) => ({ ...current, unitId: value }))}
                options={[
                  { value: "all", label: "Semua Unit" },
                  ...(units.data ?? []).map((unit) => ({ value: unit.id, label: unit.code })),
                ]}
                testid="usage-filter-unit"
              />
            </div>

            {list.isPending ? (
              <DataSkeleton className="h-64" />
            ) : list.isError ? (
              <DataError />
            ) : (list.data ?? []).length === 0 ? (
              <EmptyState message="Belum ada data pengeluaran. Isi formulir di samping untuk mencatat pengeluaran pertama." />
            ) : (
              <Table className="table-green" data-testid="usage-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Minggu</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Jenis Oli</TableHead>
                    <TableHead>Jumlah</TableHead>
                    <TableHead>Keperluan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(list.data ?? []).map((usage) => (
                    <TableRow key={usage.id} data-testid={`usage-row-${usage.id}`}>
                      <TableCell className="whitespace-nowrap">{formatDate(usage.date)}</TableCell>
                      <TableCell>Minggu {usage.week_no}</TableCell>
                      <TableCell className="font-semibold">{usage.unit_code}</TableCell>
                      <TableCell>{usage.oil_type_name}</TableCell>
                      <TableCell className="font-semibold">{formatLiter(usage.quantity)}</TableCell>
                      <TableCell className="max-w-56 truncate" title={usage.reason}>
                        {usage.reason}
                      </TableCell>
                      <TableCell>
                        <TxStatusBadge status={usage.status} />
                        {usage.revised ? (
                          <span className="ml-1 text-xs font-medium text-amber-700">(dikoreksi)</span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {usage.status === "aktif" ? (
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9"
                              onClick={() => setEditTarget(usage)}
                              data-testid={`usage-edit-button-${usage.id}`}
                            >
                              <Pencil className="h-4 w-4" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9 border-red-200 text-red-700 hover:bg-red-50"
                              onClick={() => setVoidTarget(usage)}
                              data-testid={`usage-void-button-${usage.id}`}
                            >
                              <Undo2 className="h-4 w-4" />
                              Batalkan
                            </Button>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {editTarget ? (
        <EditUsageDialog
          key={editTarget.id}
          usage={editTarget}
          oils={oils.data ?? []}
          units={units.data ?? []}
          onClose={() => setEditTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={!!voidTarget}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        title="Batalkan transaksi ini?"
        description={
          voidTarget
            ? `Pengeluaran ${voidTarget.oil_type_name} sebanyak ${formatLiter(voidTarget.quantity)} untuk unit ${voidTarget.unit_code} akan dibatalkan dan stok dikembalikan otomatis. Riwayat tetap tersimpan.`
            : ""
        }
        confirmLabel="Ya, Batalkan"
        isPending={voidTx.isPending}
        onConfirm={() => voidTarget && voidTx.mutate(voidTarget.id)}
      />
    </div>
  );
}

function EditUsageDialog({
  usage,
  oils,
  units,
  onClose,
}: {
  usage: Usage;
  oils: OilType[];
  units: Unit[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<UsageFields>({
    date: usage.date,
    week: String(usage.week_no),
    unitId: usage.unit_id,
    oilId: usage.oil_type_id,
    quantity: String(usage.quantity),
    reason: usage.reason,
  });

  const update = useMutation({
    mutationFn: () =>
      apiPut<Usage>(`/usages/${usage.id}`, {
        date: fields.date,
        week_no: Number(fields.week),
        unit_id: fields.unitId,
        oil_type_id: fields.oilId,
        quantity: Number(fields.quantity),
        reason: fields.reason.trim(),
      }),
    onSuccess: () => {
      toast.success("Perubahan berhasil disimpan", { description: "Stok oli disesuaikan otomatis." });
      invalidateStockQueries(queryClient);
      onClose();
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  const selectedOil = oils.find((oil) => oil.id === fields.oilId);
  const overStock = !!selectedOil && Number(fields.quantity) > selectedOil.current_stock;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg" data-testid="usage-edit-dialog">
        <DialogHeader>
          <DialogTitle>Edit Pengeluaran Oli</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (fields.date && fields.unitId && fields.oilId && Number(fields.quantity) > 0 && fields.reason.trim().length >= 3 && !overStock) {
              update.mutate();
            } else {
              toast.warning("Data belum lengkap", { description: "Periksa kembali isi formulir (keperluan min. 3 karakter, jumlah tidak boleh melebihi stok)." });
            }
          }}
          data-testid="usage-edit-form"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Tanggal</Label>
              <Input
                type="date"
                value={fields.date}
                onChange={(event) => setFields((current) => ({ ...current, date: event.target.value }))}
                className="h-11 text-base"
                data-testid="usage-edit-input-date"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Minggu Ke-</Label>
              <Select value={fields.week} onValueChange={(value: string) => setFields((current) => ({ ...current, week: value }))}>
                <SelectTrigger className="h-11 w-full text-base" data-testid="usage-edit-select-week">
                  <SelectValue>{(v: string | null) => (v ? `Minggu ${v}` : "Pilih minggu")}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {WEEK_OPTIONS.map((week) => (
                    <SelectItem key={week.value} value={week.value}>
                      {week.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Unit</Label>
              <Select value={fields.unitId} onValueChange={(value: string) => setFields((current) => ({ ...current, unitId: value }))}>
                <SelectTrigger className="h-11 w-full text-base" data-testid="usage-edit-select-unit">
                  <SelectValue>{(v: string | null) => units.find((unit) => unit.id === v)?.code ?? "Pilih unit"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {units.map((unit) => (
                    <SelectItem key={unit.id} value={unit.id}>
                      {unit.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Jenis Oli</Label>
              <Select value={fields.oilId} onValueChange={(value: string) => setFields((current) => ({ ...current, oilId: value }))}>
                <SelectTrigger className="h-11 w-full text-base" data-testid="usage-edit-select-oil">
                  <SelectValue>{(v: string | null) => oils.find((oil) => oil.id === v)?.name ?? "Pilih jenis oli"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {oils.map((oil) => (
                    <SelectItem key={oil.id} value={oil.id}>
                      {oil.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Jumlah Penggunaan (Liter)</Label>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={fields.quantity}
              onChange={(event) => setFields((current) => ({ ...current, quantity: event.target.value }))}
              className="h-11 text-base"
              data-testid="usage-edit-input-quantity"
            />
            {selectedOil ? (
              <p className={`text-sm font-medium ${overStock ? "text-red-700" : "text-emerald-700"}`} data-testid="usage-edit-stock-hint">
                Sisa stok {selectedOil.name}: {formatLiter(selectedOil.current_stock)}
                {overStock ? " — jumlah melebihi stok tersedia!" : ""}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Keperluan / Keterangan</Label>
            <Textarea
              value={fields.reason}
              onChange={(event) => setFields((current) => ({ ...current, reason: event.target.value }))}
              className="min-h-20 text-base"
              data-testid="usage-edit-input-reason"
            />
          </div>
          <Button type="submit" size="lg" className="h-12 w-full text-base font-bold" disabled={update.isPending} data-testid="usage-edit-submit-button">
            {update.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Simpan Data"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
