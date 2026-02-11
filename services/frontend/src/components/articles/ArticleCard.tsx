import { useState } from "react";

import type { ArticleOut } from "../../types/api";
import SeverityBadge from "../ui/SeverityBadge";

interface ArticleCardProps {
  article: ArticleOut;
  onOpenChat?: (article: ArticleOut) => void;
}

function formatDate(value: string | null) {
  if (!value) return "Unknown date";
  return new Date(value).toLocaleString();
}

export default function ArticleCard({ article, onOpenChat }: ArticleCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyUuid = async () => {
    try {
      await navigator.clipboard.writeText(article.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="rounded-xl border border-soc-border bg-soc-card p-4 shadow-panel">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold leading-tight text-soc-text">
            {article.title}
          </h3>
          <p className="mt-1 text-xs text-soc-muted">
            {article.source?.name ?? "unknown source"} • {formatDate(article.published_at)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyUuid()}
            className="rounded-full border border-soc-border px-2.5 py-1 text-[11px] text-soc-muted transition hover:bg-soc-accent-soft hover:text-soc-text"
          >
            {copied ? "UUID copiado" : "Copiar UUID"}
          </button>
          <SeverityBadge score={article.ai_analysis?.severity_score ?? 0} />
        </div>
      </header>

      <div className="mb-4 rounded-lg border border-soc-border bg-soc-bg px-3 py-2">
        <p className="text-xs uppercase tracking-[0.1em] text-soc-muted">Category</p>
        <p className="text-sm font-medium text-soc-text">
          {article.ai_analysis?.category ?? "general"}
        </p>
      </div>

      <p className="mb-4 text-sm leading-relaxed text-soc-text">
        {article.ai_analysis?.summary ?? "No AI summary available yet."}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {onOpenChat && (
          <button
            type="button"
            onClick={() => onOpenChat(article)}
            className="rounded-md bg-soc-accent px-3 py-2 text-sm font-medium text-white transition hover:bg-soc-accent/90"
          >
            Open AI chat
          </button>
        )}
        <a
          href={article.url}
          target="_blank"
          rel="noreferrer"
          className="rounded-md border border-soc-border px-3 py-2 text-sm text-soc-text transition hover:bg-soc-accent-soft"
        >
          Open source
        </a>
      </div>
    </article>
  );
}
