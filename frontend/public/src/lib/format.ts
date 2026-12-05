// Indonesian number/date formatting helpers (angka Indonesia + satuan liter).

const numberFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

export function formatNumber(value: number): string {
  return numberFormat.format(value ?? 0);
}

export function formatLiter(value: number): string {
  return `${formatNumber(value)} L`;
}

// Backend dates are ISO "YYYY-MM-DD" → tampil "DD/MM/YYYY".
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const [year, month, day] = iso.split("-");
  return year && month && day ? `${day}/${month}/${year}` : iso;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
] as const;

export const WEEK_OPTIONS = [1, 2, 3, 4, 5].map((week) => ({
  value: String(week),
  label: `Minggu ${week}`,
}));

export function weekLabel(week: number | null | undefined): string {
  return week ? `Minggu ${week}` : "-";
}

function detailToText(detail: unknown): string {
  if (detail == null) return "Terjadi kesalahan. Silakan coba lagi.";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => (item && typeof item.msg === "string" ? item.msg : JSON.stringify(item)))
      .join(" ");
  }
  if (typeof detail === "object" && typeof (detail as { msg?: unknown }).msg === "string") {
    return (detail as { msg: string }).msg;
  }
  return "Terjadi kesalahan. Silakan coba lagi.";
}

// FastAPI 422 mengirim {detail: [...]}; render mentah akan crash React. Selalu format dulu.
export function formatApiError(error: unknown): string {
  const body = error instanceof Error && "body" in error ? (error as { body?: unknown }).body : undefined;
  if (body && typeof body === "object" && "detail" in body) {
    return detailToText((body as { detail: unknown }).detail);
  }
  return detailToText(body ?? (error instanceof Error ? error.message : null));
}
