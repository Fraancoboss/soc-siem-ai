import type { ArticleOut } from "../../types/api";
import ArticleCard from "./ArticleCard";

interface ArticleFeedProps {
  items: ArticleOut[];
  loading: boolean;
  error: string | null;
  onOpenChat?: (article: ArticleOut) => void;
}

export default function ArticleFeed({
  items,
  loading,
  error,
  onOpenChat
}: ArticleFeedProps) {
  if (loading) {
    return <p className="text-sm text-soc-muted">Loading articles...</p>;
  }

  if (error) {
    return (
      <p className="rounded-lg border border-soc-critical/20 bg-soc-critical/5 p-4 text-sm text-soc-critical">
        Failed to load articles: {error}
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-soc-border bg-soc-card p-4 text-sm text-soc-muted">
        No articles found with the current filters.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {items.map((article) => (
        <ArticleCard key={article.id} article={article} onOpenChat={onOpenChat} />
      ))}
    </div>
  );
}
