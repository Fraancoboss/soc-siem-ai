import type { ArticleOut } from "../../types/api";
import SeverityBadge from "../ui/SeverityBadge";

interface ArticlesTableProps {
  items: ArticleOut[];
}

function formatDate(date: string | null) {
  if (!date) return "N/A";
  return new Date(date).toLocaleString();
}

export default function ArticlesTable({ items }: ArticlesTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-soc-border bg-soc-table-bg shadow-panel">
      <table className="min-w-full divide-y divide-soc-border">
        <thead className="bg-soc-accent-soft/50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Title
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Source
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Category
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Severity
            </th>
            <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
              Published
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-soc-border bg-soc-table-bg">
          {items.map((article) => (
            <tr key={article.id} className="hover:bg-soc-table-row-hover">
              <td className="max-w-[460px] px-4 py-3 align-top">
                <a
                  href={article.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-soc-text hover:text-soc-accent"
                >
                  {article.title}
                </a>
              </td>
              <td className="px-4 py-3 align-top text-sm text-soc-muted">
                {article.source?.name ?? "unknown"}
              </td>
              <td className="px-4 py-3 align-top text-sm text-soc-muted">
                {article.ai_analysis?.category ?? "general"}
              </td>
              <td className="px-4 py-3 align-top">
                <SeverityBadge score={article.ai_analysis?.severity_score} />
              </td>
              <td className="px-4 py-3 align-top text-sm text-soc-muted">
                {formatDate(article.published_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
