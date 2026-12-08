import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { formatApiError, formatDate, formatLiter } from "@/lib/format";
import { invalidateStockQueries } from "@/lib/keys";
import { useAuth } from "@/lib/auth";
import type { Addition, OilType, TodayResponse } from "@/lib/types";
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

export default function AdditionPage() {
  const queryClient = useQueryClient();
  const user = useAuth();
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayResponse>("/today") });
  const oils = useQuery({ queryKey: ["oil-types"], queryFn: () => apiGet<OilType[]>("/oil-types") });

  const [form, setForm] = useState({ date: "", oilId: "", quantity: "", source: "", note: "" });
  const [filters, setFilters] = useState({ dateFrom: "", dateTo: "", oilId: "all" });
  const [editTarget, setEditTarget] = useState<Addition | null>(null);
  const [voidTarget, setVoidTarget] = useState<Addition | null>(null);

  const serverDate = today.data?.date;
  useEffect(() => {
    if (serverDate) setForm((current) => (current.date ? current : { ...current, date: serverDate }));
  }, [serverDate]);
  const firstOilId = oils.data?.[0]?.id;
  useEffect(() => {
    if (firstOilId) setForm((current) => (current.oilId ? current : { ...current, oilId: firstOilId }));
  }, [firstOilId]);

  const list = useQuery({
    queryKey: ["additions", filters],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filters.dateFrom) params.set("date_from", filters.dateFrom);
      if (filters.dateTo) params.set("date_to", filters.dateTo);
      if (filters.oilId !== "all") params.set("oil_type_id", filters.oilId);
      const qs = params.toString();
      return apiGet<Addition[]>(`/additions${qs ? `?${qs}` : ""}`);
    },
  });

  const create = useMutation({
    mutationFn: () =>
      apiPost<Addition>("/additions", {
        date: form.date,
        oil_type_id: form.oilId,
        quantity: Number(form.quantity),
        source: form.source.trim(),
        note: form.note.trim(),
      }),
    onSuccess: () => {
      toast.success("Data penambahan berhasil disimpan", { description: "Stok oli otomatis bertambah." });
      setForm((current) => ({ ...current, quantity: "", source: "", note: "" }));
      invalidateStockQueries(queryClient);
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  const voidTx = useMutation({
    mutationFn: (id: string) => apiDelete<Addition>(`/additions/${id}`),
    onSuccess: () => {
      toast.success("Transaksi berhasil dibatalkan", { description: "Stok oli disesuaikan otomatis." });
      setVoidTarget(null);
      invalidateStockQueries(queryClient);
    },
    onError: (error) => toast.error("Gagal membatalkan", { description: formatApiError(error) }),
  });

  function handleSubmit() {
    if (!form.date || !form.oilId || form.quantity === "") {
      toast.warning("Lengkapi data", { description: "Tanggal, jenis oli, dan jumlah penambahan wajib diisi." });
      return;
    }
    if (!(Number(form.quantity) > 0)) {
      toast.warning("Jumlah tidak valid", { description: "Jumlah penambahan harus lebih dari 0 liter." });
      return;
    }
    create.mutate();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Input Penambahan Oli" subtitle="Catat setiap penambahan persediaan oli (stok otomatis bertambah)" />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="h-fit border-slate-200 xl:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold text-slate-800">Form Penambahan Oli</CardTitle>
            <CardDescription>
              Dicatat oleh: <strong>{user.name}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                handleSubmit();
              }}
              data-testid="addition-form"
            >
              <div className="space-y-1.5">
                <Label htmlFor="addition-date" className="text-sm font-semibold text-slate-700">
                  Tanggal Penambahan
                </Label>
                <Input
                  id="addition-date"
                  type="date"
                  value={form.date}
                  onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="addition-input-date"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Jenis Oli</Label>
                <Select value={form.oilId} onValueChange={(value: string) => setForm((current) => ({ ...current, oilId: value }))}>
                  <SelectTrigger className="h-11 w-full text-base" data-testid="addition-select-oil">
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
              <div className="space-y-1.5">
                <Label htmlFor="addition-quantity" className="text-sm font-semibold text-slate-700">
                  Jumlah Penambahan (Liter)
                </Label>
                <Input
                  id="addition-quantity"
                  type="number"
                  min="0"
                  step="0.5"
                  value={form.quantity}
                  onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="addition-input-quantity"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addition-source" className="text-sm font-semibold text-slate-700">
                  Sumber / Asal Oli (opsional)
                </Label>
                <Input
                  id="addition-source"
                  value={form.source}
                  onChange={(event) => setForm((current) => ({ ...current, source: event.target.value }))}
                  className="h-11 text-base"
                  placeholder="mis. Pabrik / Gudang Pusat"
                  data-testid="addition-input-source"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="addition-note" className="text-sm font-semibold text-slate-700">
                  Keterangan (opsional)
                </Label>
                <Textarea
                  id="addition-note"
                  value={form.note}
                  onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                  className="min-h-20 text-base"
                  placeholder="mis. Pembelian rutin bulan ini"
                  data-testid="addition-input-note"
                />
              </div>
              <Button type="submit" size="lg" className="h-12 w-full text-base font-bold" disabled={create.isPending} data-testid="addition-submit-button">
                {create.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Simpan Data"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-slate-200 xl:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold text-slate-800">Riwayat Penambahan Oli</CardTitle>
            <CardDescription>Filter berdasarkan tanggal dan jenis oli.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 print:hidden" data-testid="addition-filters">
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Tanggal Dari</Label>
                <Input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="addition-filter-date-from"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-sm font-semibold text-slate-700">Tanggal Sampai</Label>
                <Input
                  type="date"
                  value={filters.dateTo}
                  onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))}
                  className="h-11 text-base"
                  data-testid="addition-filter-date-to"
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
                testid="addition-filter-oil"
              />
            </div>

            {list.isPending ? (
              <DataSkeleton className="h-64" />
            ) : list.isError ? (
              <DataError />
            ) : (list.data ?? []).length === 0 ? (
              <EmptyState message="Belum ada data penambahan. Isi formulir di samping untuk mencatat penambahan pertama." />
            ) : (
              <Table className="table-green" data-testid="addition-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Jenis Oli</TableHead>
                    <TableHead>Jumlah</TableHead>
                    <TableHead>Sumber</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(list.data ?? []).map((addition) => (
                    <TableRow key={addition.id} data-testid={`addition-row-${addition.id}`}>
                      <TableCell className="whitespace-nowrap">{formatDate(addition.date)}</TableCell>
                      <TableCell>{addition.oil_type_name}</TableCell>
                      <TableCell className="font-semibold">{formatLiter(addition.quantity)}</TableCell>
                      <TableCell className="max-w-40 truncate" title={addition.source}>
                        {addition.source || "-"}
                      </TableCell>
                      <TableCell className="max-w-56 truncate" title={addition.note}>
                        {addition.note || "-"}
                      </TableCell>
                      <TableCell>
                        <TxStatusBadge status={addition.status} />
                        {addition.revised ? (
                          <span className="ml-1 text-xs font-medium text-amber-700">(dikoreksi)</span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {addition.status === "aktif" ? (
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9"
                              onClick={() => setEditTarget(addition)}
                              data-testid={`addition-edit-button-${addition.id}`}
                            >
                              <Pencil className="h-4 w-4" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-9 border-red-200 text-red-700 hover:bg-red-50"
                              onClick={() => setVoidTarget(addition)}
                              data-testid={`addition-void-button-${addition.id}`}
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
        <EditAdditionDialog key={editTarget.id} addition={editTarget} oils={oils.data ?? []} onClose={() => setEditTarget(null)} />
      ) : null}

      <ConfirmDialog
        open={!!voidTarget}
        onOpenChange={(open) => !open && setVoidTarget(null)}
        title="Batalkan transaksi ini?"
        description={
          voidTarget
            ? `Penambahan ${voidTarget.oil_type_name} sebanyak ${formatLiter(voidTarget.quantity)} akan dibatalkan dan stok dikurangi kembali otomatis. Riwayat tetap tersimpan.`
            : ""
        }
        confirmLabel="Ya, Batalkan"
        isPending={voidTx.isPending}
        onConfirm={() => voidTarget && voidTx.mutate(voidTarget.id)}
      />
    </div>
  );
}

function EditAdditionDialog({
  addition,
  oils,
  onClose,
}: {
  addition: Addition;
  oils: OilType[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState({
    date: addition.date,
    oilId: addition.oil_type_id,
    quantity: String(addition.quantity),
    source: addition.source,
    note: addition.note,
  });

  const update = useMutation({
    mutationFn: () =>
      apiPut<Addition>(`/additions/${addition.id}`, {
        date: fields.date,
        oil_type_id: fields.oilId,
        quantity: Number(fields.quantity),
        source: fields.source.trim(),
        note: fields.note.trim(),
      }),
    onSuccess: () => {
      toast.success("Perubahan berhasil disimpan", { description: "Stok oli disesuaikan otomatis." });
      invalidateStockQueries(queryClient);
      onClose();
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg" data-testid="addition-edit-dialog">
        <DialogHeader>
          <DialogTitle>Edit Penambahan Oli</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (fields.date && fields.oilId && Number(fields.quantity) > 0) update.mutate();
            else toast.warning("Data belum lengkap", { description: "Tanggal, jenis oli, dan jumlah wajib diisi." });
          }}
          data-testid="addition-edit-form"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Tanggal</Label>
              <Input
                type="date"
                value={fields.date}
                onChange={(event) => setFields((current) => ({ ...current, date: event.target.value }))}
                className="h-11 text-base"
                data-testid="addition-edit-input-date"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Jenis Oli</Label>
              <Select value={fields.oilId} onValueChange={(value: string) => setFields((current) => ({ ...current, oilId: value }))}>
                <SelectTrigger className="h-11 w-full text-base" data-testid="addition-edit-select-oil">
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
            <Label className="text-sm font-semibold text-slate-700">Jumlah Penambahan (Liter)</Label>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={fields.quantity}
              onChange={(event) => setFields((current) => ({ ...current, quantity: event.target.value }))}
              className="h-11 text-base"
              data-testid="addition-edit-input-quantity"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Sumber / Asal Oli (opsional)</Label>
            <Input
              value={fields.source}
              onChange={(event) => setFields((current) => ({ ...current, source: event.target.value }))}
              className="h-11 text-base"
              data-testid="addition-edit-input-source"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Keterangan (opsional)</Label>
            <Textarea
              value={fields.note}
              onChange={(event) => setFields((current) => ({ ...current, note: event.target.value }))}
              className="min-h-20 text-base"
              data-testid="addition-edit-input-note"
            />
          </div>
          <Button type="submit" size="lg" className="h-12 w-full text-base font-bold" disabled={update.isPending} data-testid="addition-edit-submit-button">
            {update.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Simpan Data"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
