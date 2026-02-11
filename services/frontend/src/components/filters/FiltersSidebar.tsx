import type { ChangeEvent } from "react";

type CVEPresent = "any" | "yes" | "no";

interface FiltersSidebarProps {
  source: string;
  category: string;
  minSeverity: string;
  dateFrom: string;
  dateTo: string;
  cvePresent: CVEPresent;
  sourceOptions: string[];
  categoryOptions: string[];
  onSourceChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onSeverityChange: (value: string) => void;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onCvePresentChange: (value: CVEPresent) => void;
  onClear: () => void;
}

export default function FiltersSidebar({
  source,
  category,
  minSeverity,
  dateFrom,
  dateTo,
  cvePresent,
  sourceOptions,
  categoryOptions,
  onSourceChange,
  onCategoryChange,
  onSeverityChange,
  onDateFromChange,
  onDateToChange,
  onCvePresentChange,
  onClear
}: FiltersSidebarProps) {
  const onSelect =
    (setter: (value: string) => void) => (event: ChangeEvent<HTMLSelectElement>) => {
      setter(event.target.value);
    };

  return (
    <aside className="h-full rounded-xl border border-soc-border bg-soc-card p-4 shadow-panel">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">
        Advanced Filters
      </h2>

      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-soc-muted">Source</span>
          <select
            value={source}
            onChange={onSelect(onSourceChange)}
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          >
            <option value="">All sources</option>
            {sourceOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-soc-muted">Category</span>
          <select
            value={category}
            onChange={onSelect(onCategoryChange)}
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          >
            <option value="">All categories</option>
            {categoryOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-soc-muted">Min severity</span>
          <select
            value={minSeverity}
            onChange={onSelect(onSeverityChange)}
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          >
            <option value="">Any</option>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((severity) => (
              <option key={severity} value={severity}>
                {severity}+
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-soc-muted">Date from</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => onDateFromChange(event.target.value)}
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-soc-muted">Date to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(event) => onDateToChange(event.target.value)}
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-soc-muted">CVE present</span>
          <select
            value={cvePresent}
            onChange={(event) => onCvePresentChange(event.target.value as CVEPresent)}
            className="w-full rounded-md border border-soc-border bg-soc-input-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          >
            <option value="any">Any</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>
      </div>

      <button
        type="button"
        onClick={onClear}
        className="mt-4 w-full rounded-md border border-soc-border px-3 py-2 text-sm text-soc-text transition hover:bg-soc-accent-soft"
      >
        Clear filters
      </button>
    </aside>
  );
}
