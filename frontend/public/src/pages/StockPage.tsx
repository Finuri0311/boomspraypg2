import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPut } from "@/lib/api";
import { formatApiError, formatLiter, formatNumber } from "@/lib/format";
import type { OilType } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import { DataError, DataSkeleton } from "@/components/States";
import { StatusBadge } from "@/components/Badges";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/lib/auth";

export default function StockPage() {
  const user = useAuth();
  const { data: oils, isPending, isError } = useQuery({
    queryKey: ["oil-types"],
    queryFn: () => apiGet<OilType[]>("/oil-types"),
  });
  const [editTarget, setEditTarget] = useState<OilType | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stok Oli"
        subtitle="Sisa Stok = Stok Awal + Total Penambahan - Total Pengeluaran (dihitung otomatis dari transaksi)"
        actions={
          user.role === "admin" ? (
            <Link to="/additions" className={buttonVariants({ size: "lg" })} data-testid="stock-add-button">
              <PackagePlus className="h-5 w-5" />
              + Tambah Oli
            </Link>
          ) : undefined
        }
      />

      {isPending ? (
        <DataSkeleton className="h-64" />
      ) : isError || !oils ? (
        <DataError />
      ) : (
        <Card className="border-slate-200">
          <CardContent className="pt-6">
            <Table className="table-green" data-testid="stock-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Jenis Oli</TableHead>
                  <TableHead>Stok Awal</TableHead>
                  <TableHead>Total Penambahan</TableHead>
                  <TableHead>Total Pengeluaran</TableHead>
                  <TableHead>Sisa Stok</TableHead>
                  <TableHead>Batas Minimum</TableHead>
                  <TableHead>Status</TableHead>
                  {user.role === "admin" ? <TableHead>Aksi</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {oils.map((oil) => (
                  <TableRow key={oil.id} data-testid={`stock-row-${oil.code}`}>
                    <TableCell>
                      <span className="flex items-center gap-2 font-semibold text-slate-900">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: oil.color }} />
                        {oil.name}
                      </span>
                    </TableCell>
                    <TableCell>{formatLiter(oil.initial_stock)}</TableCell>
                    <TableCell>{formatLiter(oil.total_additions)}</TableCell>
                    <TableCell>{formatLiter(oil.total_usages)}</TableCell>
                    <TableCell className="text-lg font-bold text-slate-900">{formatLiter(oil.current_stock)}</TableCell>
                    <TableCell>{formatLiter(oil.min_stock)}</TableCell>
                    <TableCell>
                      <StatusBadge status={oil.status} />
                    </TableCell>
                    {user.role === "admin" ? (
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9"
                          onClick={() => setEditTarget(oil)}
                          data-testid={`stock-edit-button-${oil.code}`}
                        >
                          Kelola
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="max-w-md" data-testid="stock-edit-dialog">
          <DialogHeader>
            <DialogTitle>Kelola Stok {editTarget?.name}</DialogTitle>
            <DialogDescription>
              Ubah Stok Awal dan Batas Minimum Stok. Sisa stok dihitung otomatis dari transaksi.
            </DialogDescription>
          </DialogHeader>
          {editTarget ? <EditStockForm key={editTarget.id} oil={editTarget} onDone={() => setEditTarget(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditStockForm({ oil, onDone }: { oil: OilType; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [initial, setInitial] = useState(String(oil.initial_stock));
  const [minStock, setMinStock] = useState(String(oil.min_stock));

  const save = useMutation({
    mutationFn: () =>
      apiPut<OilType>(`/oil-types/${oil.id}`, {
        initial_stock: Number(initial),
        min_stock: Number(minStock),
      }),
    onSuccess: () => {
      toast.success("Data stok berhasil diperbarui");
      void queryClient.invalidateQueries({ queryKey: ["oil-types"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["stock-recap"] });
      onDone();
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (Number(initial) >= 0 && Number(minStock) >= 0) save.mutate();
      }}
      data-testid="stock-edit-form"
    >
      <div className="space-y-1.5">
        <Label htmlFor="stock-initial" className="text-sm font-semibold text-slate-700">
          Stok Awal (Liter)
        </Label>
        <Input
          id="stock-initial"
          type="number"
          min="0"
          step="0.5"
          value={initial}
          onChange={(event) => setInitial(event.target.value)}
          className="h-11 text-base"
          data-testid="stock-input-initial"
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="stock-min" className="text-sm font-semibold text-slate-700">
          Batas Minimum Stok (Liter)
        </Label>
        <Input
          id="stock-min"
          type="number"
          min="0"
          step="0.5"
          value={minStock}
          onChange={(event) => setMinStock(event.target.value)}
          className="h-11 text-base"
          data-testid="stock-input-min"
          required
        />
      </div>
      <p className="text-sm text-slate-500">
        Sisa stok saat ini: <strong>{formatNumber(oil.current_stock)} L</strong>
      </p>
      <Button type="submit" size="lg" className="h-12 w-full text-base font-bold" disabled={save.isPending} data-testid="stock-submit-button">
        {save.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Simpan Data"}
      </Button>
    </form>
  );
}
