// State loading (skeleton) & error data — halaman tetap tampil walau fetch gagal (aturan static-preview).
export function DataSkeleton({ className = "h-40" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} data-testid="data-skeleton" />;
}

export function DataError({ message = "Tidak dapat memuat data. Coba muat ulang halaman." }: { message?: string }) {
  return (
    <div
      className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-base font-medium text-amber-900"
      data-testid="data-error"
    >
      {message}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-base font-medium text-slate-500" data-testid="empty-state">
      {message}
    </div>
  );
}
