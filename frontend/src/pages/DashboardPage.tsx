import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpCircle, PackagePlus } from "lucide-react";
import { apiGet } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatLiter, formatNumber } from "@/lib/format";
import type { DashboardData, TodayResponse } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import { DataError, DataSkeleton, EmptyState } from "@/components/States";
import { StatusBadge, TxStatusBadge, TxTypeBadge } from "@/components/Badges";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "@/lib/recharts";

export default function DashboardPage() {
  const user = useAuth();
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayResponse>("/today") });
  const todayLabel = today.data
    ? `Hari ini, ${new Date(`${today.data.date}T00:00:00`).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })}`
    : "Hari ini";
  const { data, isPending, isError } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiGet<DashboardData>("/dashboard"),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={
          <>
            <span className="block">{todayLabel}</span>
            <span className="block">
              {data ? `Ringkasan bulan ${data.month_label}` : "Ringkasan stok dan penggunaan oli"}
            </span>
          </>
        }
        actions={
          user.role === "admin" ? (
            <>
              <Link
                to="/usage"
                className={buttonVariants({ variant: "outline", size: "lg" })}
                data-testid="dashboard-quick-usage"
              >
                <ArrowUpCircle className="h-5 w-5" />
                + Input Pengeluaran
              </Link>
              <Link to="/additions" className={buttonVariants({ size: "lg" })} data-testid="dashboard-quick-addition">
                <PackagePlus className="h-5 w-5" />
                + Input Penambahan
              </Link>
            </>
          ) : undefined
        }
      />

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <DataSkeleton key={index} className="h-44" />
          ))}
        </div>
      ) : isError || !data ? (
        <DataError />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="dashboard-oil-cards">
            {data.oils.map((oil) => (
              <Card key={oil.id} className="border-slate-200">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-700">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: oil.color }} />
                    {oil.name}
                  </CardTitle>
                  <CardDescription>Sisa stok tersedia saat ini</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-end gap-2">
                    <p
                      className={`text-5xl font-bold tracking-tight ${oil.status === "habis" ? "text-red-700" : oil.status === "menipis" ? "text-amber-700" : "text-slate-900"}`}
                      data-testid={`dashboard-stock-${oil.code}`}
                    >
                      {formatNumber(oil.current_stock)}
                    </p>
                    <span className="pb-1.5 text-base font-medium text-slate-500">Liter</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={oil.status} />
                    <p className="text-sm text-slate-500">Batas minimum: {formatLiter(oil.min_stock)}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2" data-testid="dashboard-month-totals">
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Total Penggunaan Oli Bulan Ini</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-bold text-slate-900" data-testid="dashboard-usage-total">
                  {formatLiter(data.month_usage_total)}
                </p>
              </CardContent>
            </Card>
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Total Penambahan Oli Bulan Ini</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-bold text-slate-900" data-testid="dashboard-addition-total">
                  {formatLiter(data.month_addition_total)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg font-semibold text-slate-800">Grafik Penggunaan Bulan Ini</CardTitle>
                <CardDescription>Total pengeluaran per jenis oli — {data.month_label}</CardDescription>
              </CardHeader>
              <CardContent>
                {data.month_usage_total === 0 ? (
                  <EmptyState message="Belum ada data penggunaan bulan ini" />
                ) : (
                  <div className="h-64 w-full" data-testid="dashboard-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.oil_month_usage.map((oil) => ({ name: oil.name.replace("Oli ", ""), liter: oil.total }))}
                        margin={{ top: 8, right: 16, left: 8, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 13, fill: "#334155" }} stroke="#94A3B8" />
                        <YAxis
                          tick={{ fontSize: 13, fill: "#334155" }}
                          stroke="#94A3B8"
                          tickFormatter={(value: number) => `${value} L`}
                          width={56}
                        />
                        <Tooltip
                          formatter={(value: number) => [`${formatNumber(value)} Liter`, "Penggunaan"]}
                          cursor={{ fill: "#F1F5F9" }}
                          contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0" }}
                        />
                        <Bar dataKey="liter" radius={[4, 4, 0, 0]} maxBarSize={72}>
                          {data.oil_month_usage.map((oil) => (
                            <Cell key={oil.oil_type_id} fill={oil.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200">
              <CardHeader className="flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-lg font-semibold text-slate-800">Riwayat Transaksi Terbaru</CardTitle>
                  <CardDescription>8 transaksi terakhir (penambahan &amp; pengeluaran)</CardDescription>
                </div>
                <Link
                  to="/reports"
                  className="text-base font-semibold text-emerald-700 underline-offset-4 hover:underline"
                  data-testid="dashboard-recent-all-link"
                >
                  Lihat Semua
                </Link>
              </CardHeader>
              <CardContent>
                {data.recent.length === 0 ? (
                  <EmptyState message="Belum ada transaksi. Mulai dengan Input Penambahan atau Input Pengeluaran." />
                ) : (
                  <Table className="table-green" data-testid="dashboard-recent-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Tanggal</TableHead>
                        <TableHead>Jenis</TableHead>
                        <TableHead>Jenis Oli</TableHead>
                        <TableHead>Unit</TableHead>
                        <TableHead>Jumlah</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.recent.map((item) => (
                        <TableRow key={item.id} data-testid={`dashboard-recent-row-${item.id}`}>
                          <TableCell className="whitespace-nowrap">{formatDate(item.date)}</TableCell>
                          <TableCell>
                            <TxTypeBadge type={item.tx_type} />
                          </TableCell>
                          <TableCell>{item.oil_type_name}</TableCell>
                          <TableCell>{item.unit_code ?? "-"}</TableCell>
                          <TableCell className="font-semibold">{formatLiter(item.quantity)}</TableCell>
                          <TableCell>
                            {item.status === "aktif" ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <TxStatusBadge status={item.status} />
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
        </>
      )}
    </div>
  );
}
