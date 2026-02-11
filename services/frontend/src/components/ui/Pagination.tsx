interface PaginationProps {
  page: number;
  pages: number;
  total: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export default function Pagination({
  page,
  pages,
  total,
  onPageChange,
  className
}: PaginationProps) {
  const hasPrev = page > 1;
  const hasNext = page < pages;

  return (
    <div
      className={`flex items-center justify-between rounded-lg border border-soc-border bg-soc-card px-4 py-3 ${className ?? ""}`}
    >
      <p className="text-sm text-soc-muted">
        Total records: <span className="font-semibold text-soc-text">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => hasPrev && onPageChange(page - 1)}
          disabled={!hasPrev}
          className="rounded-md border border-soc-border px-3 py-1.5 text-sm text-soc-text disabled:cursor-not-allowed disabled:opacity-40"
        >
          Prev
        </button>
        <span className="rounded-md bg-soc-accent-soft px-3 py-1.5 text-sm font-medium text-soc-text">
          {page} / {Math.max(pages, 1)}
        </span>
        <button
          type="button"
          onClick={() => hasNext && onPageChange(page + 1)}
          disabled={!hasNext}
          className="rounded-md border border-soc-border px-3 py-1.5 text-sm text-soc-text disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
