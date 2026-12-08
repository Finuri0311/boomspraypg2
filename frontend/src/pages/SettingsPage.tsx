import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { formatApiError, formatDate } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import type { Unit, User, UserRole } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import ConfirmDialog from "@/components/ConfirmDialog";
import { DataError, DataSkeleton, EmptyState } from "@/components/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Pengaturan" subtitle="Kelola data unit boom sprayer dan akun pengguna" />
      <Tabs defaultValue="units">
        <TabsList className="h-11">
          <TabsTrigger value="units" className="text-base" data-testid="settings-tab-units">
            Data Unit
          </TabsTrigger>
          <TabsTrigger value="users" className="text-base" data-testid="settings-tab-users">
            Manajemen Pengguna
          </TabsTrigger>
        </TabsList>
        <TabsContent value="units" className="mt-4">
          <UnitsTab />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <UsersTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ------------------------------------------------------------------ data unit
function UnitsTab() {
  const queryClient = useQueryClient();
  const { data: units, isPending, isError } = useQuery({
    queryKey: ["units"],
    queryFn: () => apiGet<Unit[]>("/units"),
  });
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Unit | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Unit | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/units/${id}`),
    onSuccess: () => {
      toast.success("Unit berhasil dihapus");
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["units"] });
    },
    onError: (error) => toast.error("Tidak dapat menghapus", { description: formatApiError(error) }),
  });

  return (
    <div className="space-y-4">
      <Card className="border-slate-200">
        <CardHeader className="flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-lg font-semibold text-slate-800">Data Unit Boom Sprayer</CardTitle>
            <CardDescription>Unit yang punya riwayat transaksi tidak dapat dihapus.</CardDescription>
          </div>
          <Button size="lg" onClick={() => setFormOpen(true)} data-testid="unit-add-button">
            <Plus className="h-5 w-5" />
            + Tambah Unit
          </Button>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <DataSkeleton className="h-56" />
          ) : isError || !units ? (
            <DataError />
          ) : units.length === 0 ? (
            <EmptyState message="Belum ada unit. Tambahkan unit boom sprayer pertama." />
          ) : (
            <Table className="table-green" data-testid="units-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Kode Unit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {units.map((unit) => (
                  <TableRow key={unit.id} data-testid={`unit-row-${unit.code}`}>
                    <TableCell className="font-semibold text-slate-900">{unit.code}</TableCell>
                    <TableCell>
                      {unit.active ? (
                        <span className="font-medium text-emerald-700">Aktif</span>
                      ) : (
                        <span className="font-medium text-red-700">Nonaktif</span>
                      )}
                    </TableCell>
                    <TableCell>{formatDate(unit.created_at.slice(0, 10))}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9"
                          onClick={() => setEditTarget(unit)}
                          data-testid={`unit-edit-button-${unit.code}`}
                        >
                          <Pencil className="h-4 w-4" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 border-red-200 text-red-700 hover:bg-red-50"
                          onClick={() => setDeleteTarget(unit)}
                          data-testid={`unit-delete-button-${unit.code}`}
                        >
                          <Trash2 className="h-4 w-4" />
                          Hapus
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {formOpen ? <UnitFormDialog unit={null} onClose={() => setFormOpen(false)} /> : null}
      {editTarget ? <UnitFormDialog key={editTarget.id} unit={editTarget} onClose={() => setEditTarget(null)} /> : null}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Hapus unit ini?"
        description={`Unit ${deleteTarget?.code} akan dihapus permanen dari daftar unit. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus Data"
        isPending={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function UnitFormDialog({ unit, onClose }: { unit: Unit | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(unit?.code ?? "");

  const save = useMutation({
    mutationFn: () => (unit ? apiPut<Unit>(`/units/${unit.id}`, { code }) : apiPost<Unit>("/units", { code })),
    onSuccess: () => {
      toast.success(unit ? "Data unit berhasil diperbarui" : "Unit baru berhasil ditambahkan");
      void queryClient.invalidateQueries({ queryKey: ["units"] });
      onClose();
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm" data-testid="unit-form-dialog">
        <DialogHeader>
          <DialogTitle>{unit ? "Ubah Unit" : "Tambah Unit"}</DialogTitle>
          <DialogDescription>Kode unit boom sprayer, mis. BSC 12.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.trim().length >= 2) save.mutate();
            else toast.warning("Kode unit minimal 2 karakter.");
          }}
          data-testid="unit-form"
        >
          <div className="space-y-1.5">
            <Label htmlFor="unit-code" className="text-sm font-semibold text-slate-700">
              Kode Unit
            </Label>
            <Input
              id="unit-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="h-11 text-base uppercase"
              placeholder="mis. BSC 12"
              data-testid="unit-input-code"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-11" onClick={onClose} data-testid="unit-cancel-button">
              Batal
            </Button>
            <Button type="submit" className="h-11 font-bold" disabled={save.isPending} data-testid="unit-submit-button">
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Simpan Data"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ manajemen pengguna
function UsersTab() {
  const { data: users, isPending, isError } = useQuery({
    queryKey: ["users"],
    queryFn: () => apiGet<User[]>("/users"),
  });
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<User | null>(null);

  return (
    <div className="space-y-4">
      <Card className="border-slate-200">
        <CardHeader className="flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-lg font-semibold text-slate-800">Manajemen Pengguna</CardTitle>
            <CardDescription>Admin dapat mengubah data; supervisor hanya dapat melihat.</CardDescription>
          </div>
          <Button size="lg" onClick={() => setFormOpen(true)} data-testid="user-add-button">
            <Users className="h-5 w-5" />
            + Tambah Pengguna
          </Button>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <DataSkeleton className="h-56" />
          ) : isError || !users ? (
            <DataError />
          ) : (
            <Table className="table-green" data-testid="users-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(users ?? []).map((account) => (
                  <TableRow key={account.id} data-testid={`user-row-${account.username}`}>
                    <TableCell className="font-semibold text-slate-900">{account.name}</TableCell>
                    <TableCell className="font-mono text-sm">{account.username}</TableCell>
                    <TableCell>
                      {account.role === "admin" ? (
                        <span className="font-medium text-emerald-700">Admin</span>
                      ) : (
                        <span className="font-medium text-sky-700">Supervisor</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {account.active ? (
                        <span className="font-medium text-emerald-700">Aktif</span>
                      ) : (
                        <span className="font-medium text-red-700">Nonaktif</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => setEditTarget(account)}
                        data-testid={`user-edit-button-${account.username}`}
                      >
                        <Pencil className="h-4 w-4" />
                        Ubah
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {formOpen ? <UserFormDialog target={null} onClose={() => setFormOpen(false)} /> : null}
      {editTarget ? <UserFormDialog key={editTarget.id} target={editTarget} onClose={() => setEditTarget(null)} /> : null}
    </div>
  );
}

function UserFormDialog({ target, onClose }: { target: User | null; onClose: () => void }) {
  const me = useAuth();
  const queryClient = useQueryClient();
  const isSelf = target?.id === me.id;
  const [name, setName] = useState(target?.name ?? "");
  const [username, setUsername] = useState(target?.username ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>(target?.role ?? "supervisor");
  const [active, setActive] = useState(target?.active ?? true);

  const save = useMutation({
    mutationFn: () =>
      target
        ? apiPut<User>(`/users/${target.id}`, { name, role, active, ...(password ? { password } : {}) })
        : apiPost<User>("/users", { name, username, password, role }),
    onSuccess: () => {
      toast.success(target ? "Data pengguna berhasil diperbarui" : "Pengguna baru berhasil ditambahkan");
      void queryClient.invalidateQueries({ queryKey: ["users"] });
      onClose();
    },
    onError: (error) => toast.error("Gagal menyimpan", { description: formatApiError(error) }),
  });

  function handleSubmit() {
    if (name.trim().length < 2) {
      toast.warning("Nama minimal 2 karakter.");
      return;
    }
    if (!target && (username.trim().length < 3 || password.length < 5)) {
      toast.warning("Username minimal 3 karakter dan password minimal 5 karakter.");
      return;
    }
    if (target && password && password.length < 5) {
      toast.warning("Password baru minimal 5 karakter.");
      return;
    }
    save.mutate();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md" data-testid="user-form-dialog">
        <DialogHeader>
          <DialogTitle>{target ? `Ubah Pengguna: ${target.username}` : "Tambah Pengguna"}</DialogTitle>
          <DialogDescription>
            {isSelf ? "Peran dan status akun sendiri tidak dapat diubah demi keamanan." : "Lengkapi data akun pengguna."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
          data-testid="user-form"
        >
          <div className="space-y-1.5">
            <Label htmlFor="user-name" className="text-sm font-semibold text-slate-700">
              Nama Lengkap
            </Label>
            <Input
              id="user-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-11 text-base"
              placeholder="mis. Budi Santoso"
              data-testid="user-input-name"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="user-username" className="text-sm font-semibold text-slate-700">
              Username
            </Label>
            <Input
              id="user-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-11 text-base"
              placeholder="mis. budi"
              autoComplete="off"
              disabled={!!target}
              data-testid="user-input-username"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="user-password" className="text-sm font-semibold text-slate-700">
              {target ? "Password Baru (kosongkan jika tidak diubah)" : "Password"}
            </Label>
            <Input
              id="user-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-11 text-base"
              autoComplete="new-password"
              data-testid="user-input-password"
              required={!target}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-semibold text-slate-700">Peran</Label>
            <Select value={role} onValueChange={(value: string) => setRole(value as UserRole)} disabled={isSelf}>
              <SelectTrigger className="h-11 w-full text-base" data-testid="user-select-role">
                <SelectValue>{(v: string | null) => (v === "admin" ? "Admin" : "Supervisor")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="supervisor">Supervisor / Viewer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="user-active"
              checked={active}
              onCheckedChange={(checked) => setActive(checked === true)}
              disabled={isSelf}
              data-testid="user-checkbox-active"
            />
            <Label htmlFor="user-active" className="text-base text-slate-700">
              Akun aktif (dapat login)
            </Label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-11" onClick={onClose} data-testid="user-cancel-button">
              Batal
            </Button>
            <Button type="submit" className="h-11 font-bold" disabled={save.isPending} data-testid="user-submit-button">
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Simpan Data"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
