export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4 animate-pulse" aria-label="Loading content">
      <div className="h-7 w-52 rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} className="h-28 rounded-xl bg-slate-200/80 dark:bg-slate-800/80" />
        ))}
      </div>
      <div className="space-y-2.5 pt-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
        ))}
      </div>
    </div>
  );
}
