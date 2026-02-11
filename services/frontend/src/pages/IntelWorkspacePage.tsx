import { useEffect, useMemo, useState } from "react";

import ArticleFeed from "../components/articles/ArticleFeed";
import ArticleChatSidebar from "../components/chat/ArticleChatSidebar";
import FeedToolbar, { type FeedSortOption } from "../components/feed/FeedToolbar";
import FiltersSidebar from "../components/filters/FiltersSidebar";
import Pagination from "../components/ui/Pagination";
import { getArticles, searchArticles } from "../services/api";
import type { ArticleOut } from "../types/api";

const PAGE_SIZE = 12;
const FETCH_LIMIT = 100;

type CVEPresent = "any" | "yes" | "no";

function uniqueSorted(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
}

function getEventDate(article: ArticleOut) {
  return article.published_at ?? article.fetched_at;
}

function hasCve(article: ArticleOut) {
  const entities = article.ai_analysis?.entities;
  if (!entities || typeof entities !== "object") return false;
  const cves = (entities as { cves?: unknown }).cves;
  if (!Array.isArray(cves)) return false;
  return cves.some(
    (value) =>
      typeof value === "string" &&
      value.trim() !== "" &&
      value.trim().toLowerCase() !== "n/a"
  );
}

export default function IntelWorkspacePage() {
  const [source, setSource] = useState("");
  const [category, setCategory] = useState("");
  const [minSeverity, setMinSeverity] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [cvePresent, setCvePresent] = useState<CVEPresent>("any");
  const [sortBy, setSortBy] = useState<FeedSortOption>("newest");
  const [searchInput, setSearchInput] = useState("");
  const [searchApplied, setSearchApplied] = useState("");
  const [page, setPage] = useState(1);

  const [sourceOptions, setSourceOptions] = useState<string[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);

  const [rawItems, setRawItems] = useState<ArticleOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    let active = true;

    const loadFilterOptions = async () => {
      try {
        const response = await getArticles({ page: 1, perPage: FETCH_LIMIT });
        if (!active) return;

        setSourceOptions(uniqueSorted(response.items.map((item) => item.source?.name ?? "")));
        setCategoryOptions(
          uniqueSorted(response.items.map((item) => item.ai_analysis?.category ?? ""))
        );
      } catch {
        if (!active) return;
        setSourceOptions([]);
        setCategoryOptions([]);
      }
    };

    void loadFilterOptions();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadFeed = async () => {
      setLoading(true);
      setError(null);
      try {
        const items = searchApplied.trim()
          ? await searchArticles(searchApplied.trim(), FETCH_LIMIT)
          : (await getArticles({ page: 1, perPage: FETCH_LIMIT })).items;
        if (!active) return;
        setRawItems(items);
      } catch (err) {
        if (!active) return;
        setRawItems([]);
        setError(err instanceof Error ? err.message : "Unable to load feed");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadFeed();
    return () => {
      active = false;
    };
  }, [searchApplied]);

  useEffect(() => {
    setPage(1);
  }, [source, category, minSeverity, dateFrom, dateTo, cvePresent, sortBy, searchApplied]);

  const filteredItems = useMemo(() => {
    let items = [...rawItems];

    if (source) {
      items = items.filter((item) => item.source?.name === source);
    }
    if (category) {
      items = items.filter((item) => item.ai_analysis?.category === category);
    }
    if (minSeverity) {
      const min = Number(minSeverity);
      items = items.filter((item) => (item.ai_analysis?.severity_score ?? 0) >= min);
    }
    if (dateFrom) {
      const from = new Date(`${dateFrom}T00:00:00Z`);
      items = items.filter((item) => new Date(getEventDate(item)).getTime() >= from.getTime());
    }
    if (dateTo) {
      const to = new Date(`${dateTo}T23:59:59Z`);
      items = items.filter((item) => new Date(getEventDate(item)).getTime() <= to.getTime());
    }
    if (cvePresent !== "any") {
      items = items.filter((item) => (cvePresent === "yes" ? hasCve(item) : !hasCve(item)));
    }

    items.sort((a, b) => {
      const severityA = a.ai_analysis?.severity_score ?? 0;
      const severityB = b.ai_analysis?.severity_score ?? 0;
      const timeA = new Date(getEventDate(a)).getTime();
      const timeB = new Date(getEventDate(b)).getTime();

      if (sortBy === "oldest") return timeA - timeB;
      if (sortBy === "severity_desc") return severityB - severityA || timeB - timeA;
      if (sortBy === "severity_asc") return severityA - severityB || timeB - timeA;
      return timeB - timeA;
    });

    return items;
  }, [rawItems, source, category, minSeverity, dateFrom, dateTo, cvePresent, sortBy]);

  const localSourceOptions = useMemo(
    () =>
      uniqueSorted([
        ...sourceOptions,
        ...rawItems.map((item) => item.source?.name ?? "")
      ]),
    [rawItems, sourceOptions]
  );
  const localCategoryOptions = useMemo(
    () =>
      uniqueSorted([
        ...categoryOptions,
        ...rawItems.map((item) => item.ai_analysis?.category ?? "")
      ]),
    [categoryOptions, rawItems]
  );

  const pages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const visibleItems = filteredItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openChat = (article: ArticleOut) => {
    setSelectedArticle(article);
    setChatOpen(true);
  };

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-4 overflow-hidden">
      <header className="rounded-xl border border-soc-border bg-soc-card p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">
              Cyber intelligence feed
            </p>
            <h1 className="text-xl font-semibold text-soc-text">
              Secure Core News Threat Workspace
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setChatOpen((current) => !current)}
            className="rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text hover:bg-soc-accent-soft"
          >
            {chatOpen ? "Hide AI chat" : "Show AI chat"}
          </button>
        </div>
      </header>

      <section
        className={`grid min-h-0 gap-4 ${
          chatOpen
            ? "lg:grid-cols-[280px_minmax(0,1fr)_auto]"
            : "lg:grid-cols-[280px_minmax(0,1fr)]"
        }`}
      >
        <div className="hidden min-h-0 lg:block">
          <FiltersSidebar
            source={source}
            category={category}
            minSeverity={minSeverity}
            dateFrom={dateFrom}
            dateTo={dateTo}
            cvePresent={cvePresent}
            sourceOptions={localSourceOptions}
            categoryOptions={localCategoryOptions}
            onSourceChange={setSource}
            onCategoryChange={setCategory}
            onSeverityChange={setMinSeverity}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            onCvePresentChange={setCvePresent}
            onClear={() => {
              setSource("");
              setCategory("");
              setMinSeverity("");
              setDateFrom("");
              setDateTo("");
              setCvePresent("any");
            }}
          />
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden">
          <FeedToolbar
            searchInput={searchInput}
            searchApplied={searchApplied}
            sortBy={sortBy}
            onSearchInputChange={setSearchInput}
            onSearchSubmit={() => {
              const next = searchInput.trim();
              setSearchApplied(next.length >= 2 ? next : "");
            }}
            onClearSearch={() => {
              setSearchInput("");
              setSearchApplied("");
            }}
            onSortChange={setSortBy}
          />

          <div className="my-3 lg:hidden">
            <FiltersSidebar
              source={source}
              category={category}
              minSeverity={minSeverity}
              dateFrom={dateFrom}
              dateTo={dateTo}
              cvePresent={cvePresent}
              sourceOptions={localSourceOptions}
              categoryOptions={localCategoryOptions}
              onSourceChange={setSource}
              onCategoryChange={setCategory}
              onSeverityChange={setMinSeverity}
              onDateFromChange={setDateFrom}
              onDateToChange={setDateTo}
              onCvePresentChange={setCvePresent}
              onClear={() => {
                setSource("");
                setCategory("");
                setMinSeverity("");
                setDateFrom("");
                setDateTo("");
                setCvePresent("any");
              }}
            />
          </div>

          <div className="relative min-h-0 flex-1">
            <div className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,rgba(var(--soc-bg),1),rgba(var(--soc-bg),0))]" />
            <div className="pointer-events-none absolute -bottom-3 left-0 right-0 z-10 h-6 bg-[linear-gradient(to_top,rgba(var(--soc-bg),1),rgba(var(--soc-bg),0))]" />
            <div className="mt-3 h-full overflow-y-auto pr-1 pb-16">
              <ArticleFeed
                items={visibleItems}
                loading={loading}
                error={error}
                onOpenChat={openChat}
              />
            </div>
          </div>

          <Pagination
            className="mt-3 shrink-0"
            page={safePage}
            pages={pages}
            total={filteredItems.length}
            onPageChange={setPage}
          />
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
