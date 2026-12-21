import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "@/lib/recharts";
import { apiGet } from "@/lib/api";
import { formatDate, formatLiter, formatNumber } from "@/lib/format";
import type { EvaluationData, EvaluationOil, OilType, Unit } from "@/lib/types";
import PageHeader from "@/components/PageHeader";
import { DataError, DataSkeleton, EmptyState } from "@/components/States";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import FilterSelect from "@/components/FilterSelect";

export default function EvaluationPage() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [unitId, setUnitId] = useState("all");
  const [oilId, setOilId] = useState("all");
  const units = useQuery({ queryKey: ["units"], queryFn: () => apiGet<Unit[]>("/units") });
  const oils = useQuery({ queryKey: ["oil-types"], queryFn: () => apiGet<OilType[]>("/oil-types") });
  const validRange = Boolean(startDate && endDate && startDate <= endDate);
  const query = useQuery({
    queryKey: ["evaluation", startDate, endDate, unitId, oilId],
    enabled: validRange,
    queryFn: () => {
      const params = new URLSearchParams({ start_date: startDate, end_date: endDate });
      if (unitId !== "all") params.set("unit_id", unitId);
      if (oilId !== "all") params.set("oil_type_id", oilId);
      return apiGet<EvaluationData>(`/evaluation?${params.toString()}`);
    },
  });
  const periodLabel = startDate && endDate ? `${formatDate(startDate)} - ${formatDate(endDate)}` : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluasi"
        subtitle="Grafik penggunaan oli per unit boom sprayer berdasarkan rentang tanggal yang dipilih"
      />

      <Card className="border-slate-200 print:hidden">
        <CardContent className="flex flex-wrap items-end gap-3 py-4" data-testid="evaluation-filters">
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Dari Tanggal
            <Input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="h-10 w-full sm:w-48"
              data-testid="evaluation-filter-start-date"
            />
          </label>
          <FilterSelect
            label="Unit"
            value={unitId}
            onChange={setUnitId}
            options={[
              { value: "all", label: "Semua Unit" },
              ...(units.data ?? []).map((unit) => ({ value: unit.id, label: unit.code })),
            ]}
            testid="evaluation-filter-unit"
          />
          <FilterSelect
            label="Jenis Oli"
            value={oilId}
            onChange={setOilId}
            options={[
              { value: "all", label: "Semua Jenis Oli" },
              ...(oils.data ?? []).map((oil) => ({ value: oil.id, label: oil.name })),
            ]}
            testid="evaluation-filter-oil"
          />
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            Sampai Tanggal
            <Input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="h-10 w-full sm:w-48"
              data-testid="evaluation-filter-end-date"
            />
          </label>
        </CardContent>
      </Card>

      {!startDate || !endDate ? (
        <EmptyState message="Pilih tanggal mulai dan tanggal akhir untuk menampilkan evaluasi." />
      ) : startDate > endDate ? (
        <EmptyState message="Tanggal mulai tidak boleh melewati tanggal akhir." />
      ) : query.isPending ? (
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
                <CardDescription>Penggunaan Tertinggi</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-slate-900" data-testid="evaluation-highest-unit">
                  {query.data.highest?.unit_code ?? "-"}
                </p>
                {query.data.highest ? <p className="mt-1 text-sm text-slate-600">{query.data.highest.oil_type_name}</p> : null}
                <Badge variant="outline" className="mt-2 text-sm font-semibold text-slate-700">
                  {formatLiter(query.data.highest?.total ?? 0)}
                </Badge>
              </CardContent>
            </Card>
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Penggunaan Terendah</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-slate-900" data-testid="evaluation-lowest-unit">
                  {query.data.lowest?.unit_code ?? "-"}
                </p>
                {query.data.lowest ? <p className="mt-1 text-sm text-slate-600">{query.data.lowest.oil_type_name}</p> : null}
                <Badge variant="outline" className="mt-2 text-sm font-semibold text-slate-700">
                  {formatLiter(query.data.lowest?.total ?? 0)}
                </Badge>
              </CardContent>
            </Card>
            <Card className="border-slate-200">
              <CardHeader className="pb-2">
                <CardDescription>Total Penggunaan Sesuai Filter</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold text-slate-900" data-testid="evaluation-grand-total">
                  {formatLiter(query.data.grand_total)}
                </p>
                <p className="mt-2 text-sm text-slate-500">Periode: {periodLabel}</p>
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
