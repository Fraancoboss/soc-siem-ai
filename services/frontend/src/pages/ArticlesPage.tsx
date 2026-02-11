import { useEffect, useMemo, useState } from "react";
import ArticlesTable from "../components/articles/ArticlesTable";
import Pagination from "../components/ui/Pagination";
import { getOverviewStats } from "../services/api";
import { useArticles } from "../hooks/useArticles";

const PER_PAGE = 20;

export default function ArticlesPage() {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [minSeverity, setMinSeverity] = useState("");
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);

  const { data, loading, error } = useArticles({
    page,
    perPage: PER_PAGE,
    source: "",
    category,
    minSeverity
  });

  useEffect(() => {
    getOverviewStats()
      .then((stats) => {
        setCategoryOptions(stats.categories.map((c) => c.category));
      })
      .catch(() => {
        setCategoryOptions([]);
      });
  }, []);

  useEffect(() => {
    setPage(1);
  }, [category, minSeverity]);

  const hasData = Boolean(data && data.items.length > 0);
  const severityOptions = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const value = i + 1;
        return { label: `${value}+`, value: String(value) };
      }),
    []
  );

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-soc-border bg-soc-card p-4 shadow-panel">
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            >
              <option value="">All categories</option>
              {categoryOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Severity
            </label>
            <select
              value={minSeverity}
              onChange={(e) => setMinSeverity(e.target.value)}
              className="w-full rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text outline-none ring-soc-accent focus:ring-2"
            >
              <option value="">All severities</option>
              {severityOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  Severity {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <p className="text-sm text-soc-muted">Loading articles...</p>
      ) : error ? (
        <p className="rounded-lg border border-soc-critical/20 bg-soc-critical/5 p-4 text-sm text-soc-critical">
          Failed to load articles: {error}
        </p>
      ) : hasData && data ? (
        <>
          <ArticlesTable items={data.items} />
          <Pagination
            page={data.page}
            pages={data.pages}
            total={data.total}
            onPageChange={setPage}
          />
        </>
      ) : (
        <p className="rounded-lg border border-soc-border bg-soc-card p-4 text-sm text-soc-muted">
          No articles found for the current filters.
        </p>
      )}
    </div>
  );
}
