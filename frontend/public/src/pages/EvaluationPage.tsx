import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "@/lib/recharts";
import { apiGet } from "@/lib/api";
import { formatLiter, formatNumber, MONTHS, WEEK_OPTIONS } from "@/lib/format";
import type { EvaluationData, EvaluationOil, TodayResponse } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import FilterSelect from "@/components/FilterSelect";
import { DataError, DataSkeleton, EmptyState } from "@/components/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function EvaluationPage() {
  const today = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayResponse>("/today") });
  const serverDate = today.data?.date;

  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [week, setWeek] = useState("all");

  useEffect(() => {
    if (!serverDate) return;
    const [y, m] = serverDate.split("-");
    setYear((current) => current || y);
    setMonth((current) => current || String(Number(m)));
  }, [serverDate]);

  const ready = Boolean(month && year);
  const query = useQuery({
    queryKey: ["evaluation", year, month, week],
    enabled: ready,
    queryFn: () =>
      apiGet<EvaluationData>(`/evaluation?year=${year}&month=${month}${week === "all" ? "" : `&week=${week}`}`),
  });

  const thisYear = Number(year) || new Date().getFullYear();
  const years = [0, 1, 2, 3].map((offset) => String(thisYear - offset));
  const monthLabel = `${MONTHS[Number(month) - 1] ?? ""} ${year}`.trim();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluasi Mingguan"
        subtitle="Grafik penggunaan oli per unit boom sprayer — data otomatis dari transaksi pengeluaran"
      />

      <Card className="border-slate-200 print:hidden">
        <CardContent className="flex flex-wrap items-end gap-3 py-4" data-testid="evaluation-filters">
          <FilterSelect
            label="Bulan"
            value={month || "0"}
            onChange={setMonth}
            options={[{ value: "0", label: "Pilih Bulan" }, ...MONTHS.map((name, index) => ({ value: String(index + 1), label: name }))]}
            testid="evaluation-filter-month"
          />
          <FilterSelect
            label="Tahun"
            value={year || "0"}
            onChange={setYear}
            options={[{ value: "0", label: "Pilih Tahun" }, ...years.map((y) => ({ value: y, label: y }))]}
            testid="evaluation-filter-year"
          />
          <FilterSelect
            label="Minggu"
            value={week}
            onChange={setWeek}
            options={[{ value: "all", label: "Keseluruhan Bulan" }, ...WEEK_OPTIONS]}
            testid="evaluation-filter-week"
          />
        </CardContent>
      </Card>

      {!ready || query.isPending ? (
        <DataSkeleton className="h-96" />
      ) : query.isError ? (
        <DataError />
      ) : !query.data || query.data.grand_total === 0 ? (
        <EmptyState message="Belum ada data penggunaan pada periode ini" />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3" data-testid="evaluation-summary">
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Unit Penggunaan Tertinggi</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-slate-900" data-testid="evaluation-highest-unit">
                  {query.data.highest?.unit_code ?? "-"}
                </p>
                <Badge variant="outline" className="mt-2 text-sm font-semibold text-slate-700">
                  {formatLiter(query.data.highest?.total ?? 0)}
                </Badge>
              </CardContent>
            </Card>
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Unit Penggunaan Terendah</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-slate-900" data-testid="evaluation-lowest-unit">
                  {query.data.lowest?.unit_code ?? "-"}
                </p>
                <Badge variant="outline" className="mt-2 text-sm font-semibold text-slate-700">
                  {formatLiter(query.data.lowest?.total ?? 0)}
                </Badge>
              </CardContent>
            </Card>
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Total Penggunaan Seluruh Unit</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-slate-900" data-testid="evaluation-grand-total">
                  {formatLiter(query.data.grand_total)}
                </p>
                <p className="mt-2 text-sm text-slate-500">Periode: {monthLabel}</p>
              </CardContent>
            </Card>
          </div>

          {query.data.oils.map((oil) => (
            <OilChartCard key={oil.oil_type_id} oil={oil} />
          ))}
        </div>
      )}
    </div>
  );
}

function OilChartCard({ oil }: { oil: EvaluationOil }) {
  const rows = oil.rows.map((row) => ({ unit: row.unit_code, liter: row.total }));
  const average = oil.rows.length ? oil.total / oil.rows.length : 0;
  return (
    <Card className="border-slate-200">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-lg font-semibold text-slate-800">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: oil.color }} />
            Grafik Penggunaan {oil.name}
          </span>
          <Badge variant="outline" className="text-sm font-semibold text-slate-700" data-testid={`evaluation-total-${oil.oil_type_id}`}>
            Total: {formatLiter(oil.total)}
          </Badge>
        </CardTitle>
        <CardDescription>Sumbu X: nama unit, sumbu Y: total penggunaan (liter) — diurutkan dari tertinggi</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p
            className="py-10 text-center text-base font-medium text-slate-500"
            data-testid={`evaluation-empty-${oil.oil_type_id}`}
          >
            Belum ada data penggunaan pada periode ini
          </p>
        ) : (
          <div className="h-72 w-full" data-testid={`evaluation-chart-${oil.oil_type_id}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 12, right: 24, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="unit" tick={{ fontSize: 13, fill: "#334155" }} stroke="#94A3B8" />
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
                {average > 0 ? (
                  <ReferenceLine
                    y={average}
                    stroke="#94A3B8"
                    strokeDasharray="6 4"
                    label={{ value: "Rata-rata", position: "insideTopRight", fontSize: 12, fill: "#475569" }}
                  />
                ) : null}
                <Bar dataKey="liter" fill={oil.color} radius={[4, 4, 0, 0]} maxBarSize={64} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
