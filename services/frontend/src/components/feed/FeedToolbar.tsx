import type { FormEvent } from "react";

export type FeedSortOption =
  | "newest"
  | "oldest"
  | "severity_desc"
  | "severity_asc";

interface FeedToolbarProps {
  searchInput: string;
  searchApplied: string;
  sortBy: FeedSortOption;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: () => void;
  onClearSearch: () => void;
  onSortChange: (value: FeedSortOption) => void;
}

export default function FeedToolbar({
  searchInput,
  searchApplied,
  sortBy,
  onSearchInputChange,
  onSearchSubmit,
  onClearSearch,
  onSortChange
}: FeedToolbarProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearchSubmit();
  };

  return (
    <section className="rounded-xl border border-soc-border bg-soc-card px-4 py-2 shadow-panel">
      <form
        onSubmit={submit}
        className="flex flex-col gap-2 lg:flex-row lg:items-center"
      >
        <div className="flex items-center gap-2 lg:flex-1">
          <input
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Search by title or AI summary..."
            className="h-10 w-full rounded-md border border-soc-border bg-soc-bg px-3 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
          />
          <button
            type="submit"
            className="h-10 rounded-md bg-soc-accent px-4 text-sm font-medium text-white"
          >
            Search
          </button>
        </div>

        <label className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-[0.08em] text-soc-muted">
            Sort
          </span>
          <select
            value={sortBy}
            onChange={(event) => onSortChange(event.target.value as FeedSortOption)}
            className="h-10 w-full rounded-md border border-soc-border bg-soc-bg px-3 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2 lg:w-[220px]"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="severity_desc">Highest severity</option>
            <option value="severity_asc">Lowest severity</option>
          </select>
        </label>
      </form>

      {searchApplied && (
        <div className="mt-3 flex items-center justify-between rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm">
          <span className="text-soc-muted">
            Results for: <span className="font-medium text-soc-text">{searchApplied}</span>
          </span>
          <button
            type="button"
            onClick={onClearSearch}
            className="rounded-md border border-soc-border px-2 py-1 text-xs text-soc-text hover:bg-soc-accent-soft"
          >
            Clear search
          </button>
        </div>
      )}
    </section>
  );
}
