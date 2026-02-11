import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import ArticleFeed from "../components/articles/ArticleFeed";
import ArticleChatSidebar from "../components/chat/ArticleChatSidebar";
import { useAuth } from "../context/AuthContext";
import { getFreshArticles } from "../services/api";
import type { ArticleOut } from "../types/api";

export default function FreshNewsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<ArticleOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const isPro = user?.plan === "pro";

  const loadFresh = async () => {
    if (!isPro) return;
    setLoading(true);
    setError(null);
    try {
      const response = await getFreshArticles(20);
      setItems(response);
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : "Unable to load fresh news");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPro]);

  if (!isPro) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-soc-border bg-soc-card p-6 shadow-panel">
        <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Pro Intelligence</p>
        <h1 className="mt-2 text-2xl font-semibold text-soc-text">Fresh News</h1>
        <p className="mt-2 rounded-md border border-soc-high/30 bg-soc-high/10 px-3 py-2 text-sm text-soc-high">
          Pro Intelligence required
        </p>
        <p className="mt-3 text-sm text-soc-muted">
          Upgrade your plan to unlock personalized and profile-driven threat prioritization.
        </p>
        <Link
          to="/pricing"
          className="mt-4 inline-flex rounded-md bg-soc-accent px-4 py-2 text-sm font-medium text-white"
        >
          View pricing
        </Link>
      </div>
    );
  }

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-4 overflow-hidden">
      <header className="rounded-xl border border-soc-border bg-soc-card p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">
              Pro Intelligence
            </p>
            <h1 className="text-xl font-semibold text-soc-text">Fresh News</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setChatOpen((current) => !current)}
              className="rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text hover:bg-soc-accent-soft"
            >
              {chatOpen ? "Hide AI chat" : "Show AI chat"}
            </button>
            <button
              type="button"
              onClick={() => void loadFresh()}
              className="rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text hover:bg-soc-accent-soft"
            >
              Refresh
            </button>
          </div>
        </div>
      </header>

      <section
        className={`grid min-h-0 gap-4 ${
          chatOpen ? "lg:grid-cols-[minmax(0,1fr)_auto]" : "lg:grid-cols-[minmax(0,1fr)]"
        }`}
      >
        <div className="relative min-h-0 flex-1">
          <div className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,rgba(var(--soc-bg),1),rgba(var(--soc-bg),0))]" />
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 h-6 bg-[linear-gradient(to_top,rgba(var(--soc-bg),1),rgba(var(--soc-bg),0))]" />
          <div className="mt-3 h-full overflow-y-auto pr-1 pb-4">
            <ArticleFeed
              items={items}
              loading={loading}
              error={error}
              onOpenChat={(article) => {
                setSelectedArticle(article);
                setChatOpen(true);
              }}
            />
          </div>
        </div>

        {chatOpen && (
          <div className="hidden min-h-0 lg:block lg:w-fit">
            <ArticleChatSidebar
              article={selectedArticle}
              isOpen={chatOpen}
              onClose={() => setChatOpen(false)}
              className="h-full"
            />
          </div>
        )}
      </section>
    </div>
  );
}
