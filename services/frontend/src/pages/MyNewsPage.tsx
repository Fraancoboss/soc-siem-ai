import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";

import { CriticalAlertCard } from "../components/alerts/CriticalAlertCard";
import ArticleFeed from "../components/articles/ArticleFeed";
import MyNewsChatSidebar from "../components/chat/MyNewsChatSidebar";
import StatCard from "../components/ui/StatCard";
import { useAuth } from "../context/AuthContext";
import { getCriticalArticles, getMyNewsArticles, getUserProfile } from "../services/api";
import type { ArticleOut, CriticalAlert, UserProfile } from "../types/api";

type SocThreatLevel = "CRITICAL" | "ELEVATED" | "NORMAL";

function hasRelevantCve(article: ArticleOut) {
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

function profileTokens(value: string | null | undefined) {
  if (!value) return [];
  return value
    .split(/[,;|]+/)
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

function matchesSector(article: ArticleOut, sectorTokens: string[]) {
  if (sectorTokens.length === 0) return false;
  const blob = [
    article.title,
    article.ai_analysis?.summary ?? "",
    article.ai_analysis?.category ?? "",
    article.source?.name ?? ""
  ]
    .join(" ")
    .toLowerCase();
  return sectorTokens.some((token) => blob.includes(token));
}

function matchesStack(article: ArticleOut, stackTokens: string[]) {
  if (stackTokens.length === 0) return false;
  const blob = [
    article.title,
    article.ai_analysis?.summary ?? "",
    article.ai_analysis?.category ?? "",
    article.source?.name ?? ""
  ]
    .join(" ")
    .toLowerCase();
  return stackTokens.some((token) => blob.includes(token));
}

function articleEventDate(article: ArticleOut) {
  return new Date(article.published_at ?? article.fetched_at);
}

function isWithinLastHours(article: ArticleOut, hours: number) {
  const eventDate = articleEventDate(article);
  if (Number.isNaN(eventDate.getTime())) return false;
  return Date.now() - eventDate.getTime() <= hours * 60 * 60 * 1000;
}

function scoreNewsAlert(article: ArticleOut, sectorTokens: string[], stackTokens: string[]) {
  const severity = article.ai_analysis?.severity_score ?? 0;
  let score = 0;

  if (severity >= 8) score += 3;
  if (hasRelevantCve(article)) score += 2;
  if (matchesSector(article, sectorTokens)) score += 2;
  if (matchesStack(article, stackTokens)) score += 2;
  if (severity >= 9) score += 1;
  if (severity >= 7) score += 1;

  return score;
}

function resolveSocThreatLevel(alertScores: number[]): SocThreatLevel {
  const maxScore = alertScores.length ? Math.max(...alertScores) : 0;
  if (maxScore >= 8) return "CRITICAL";
  if (maxScore >= 6) return "ELEVATED";
  return "NORMAL";
}

export default function MyNewsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<ArticleOut[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [criticalAlerts, setCriticalAlerts] = useState<CriticalAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isPro = user?.plan === "pro";

  const loadMyNews = async () => {
    if (!isPro) {
      setCriticalAlerts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [articles, userProfile, criticalData] = await Promise.all([
        getMyNewsArticles(50),
        getUserProfile().catch(() => null),
        getCriticalArticles().catch(() => ({ alerts: [] }))
      ]);
      setItems(articles);
      setProfile(userProfile);
      setCriticalAlerts(criticalData.alerts);
    } catch (err) {
      setItems([]);
      setProfile(null);
      setCriticalAlerts([]);
      setError(err instanceof Error ? err.message : "Unable to load personalized feed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMyNews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPro]);

  const summary = useMemo(() => {
    const criticalAlerts = items.filter(
      (item) => (item.ai_analysis?.severity_score ?? 0) >= 9 && isWithinLastHours(item, 24)
    ).length;
    const relevantCves = items.filter(hasRelevantCve).length;
    const sectorTokens = profileTokens(profile?.sector);
    const newSectorAlerts = items.filter((item) =>
      matchesSector(item, sectorTokens) && isWithinLastHours(item, 24)
    ).length;

    return {
      criticalAlerts,
      relevantCves,
      newSectorAlerts
    };
  }, [items, profile]);

  const profileContext = useMemo(() => {
    return {
      role: profile?.role?.trim() || "Not set",
      sector: profile?.sector?.trim() || "Not set",
      stack: profile?.stack?.trim() || "Not set"
    };
  }, [profile]);

  const socStatus = useMemo(() => {
    const sectorTokens = profileTokens(profile?.sector);
    const stackTokens = profileTokens(profile?.stack);
    const scores = items.map((item) => scoreNewsAlert(item, sectorTokens, stackTokens));
    const level = resolveSocThreatLevel(scores);
    const styles: Record<SocThreatLevel, { shell: string; tone: string; message: string }> = {
      CRITICAL: {
        shell: "border-soc-critical/50 bg-soc-critical/10",
        tone: "text-soc-critical",
        message: "Threat landscape: CRITICAL — multiple high-priority threats match your profile."
      },
      ELEVATED: {
        shell: "border-soc-high/50 bg-soc-high/10",
        tone: "text-soc-high",
        message: "Threat landscape: ELEVATED — several relevant threats need attention."
      },
      NORMAL: {
        shell: "border-soc-accent/45 bg-soc-accent-soft/35",
        tone: "text-soc-accent",
        message: "Threat landscape: NORMAL — no unusual escalation in your personalized feed."
      }
    };
    return styles[level];
  }, [items, profile]);

  if (!isPro) {
    return <Navigate to="/account#billing" replace />;
  }

  return (
    <div className="grid h-full grid-rows-[auto_auto_auto_auto_minmax(0,1fr)] gap-3 overflow-hidden">
      <div className={`flex h-[52px] items-center rounded-lg border px-3 ${socStatus.shell}`}>
        <div>
          <p className={`text-xs font-semibold uppercase tracking-[0.08em] ${socStatus.tone}`}>
            SOC Status
          </p>
          <p className="text-sm text-soc-text">{socStatus.message}</p>
        </div>
      </div>

      <header className="rounded-xl border border-soc-border bg-soc-card p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Pro Intelligence</p>
            <h1 className="text-xl font-semibold text-soc-text">Your Threat Feed</h1>
            <p className="mt-1 text-sm text-soc-muted">
              Personalized threat intelligence based on your role, stack and sector.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMyNews()}
            className="rounded-md border border-soc-border bg-soc-bg px-3 py-2 text-sm text-soc-text hover:bg-soc-accent-soft"
          >
            Refresh
          </button>
        </div>
      </header>

      <section className="grid gap-3 md:grid-cols-3">
        <StatCard label="Critical alerts (24h)" value={summary.criticalAlerts} tone="accent" />
        <StatCard label="Relevant CVEs" value={summary.relevantCves} />
        <StatCard label="New sector alerts" value={summary.newSectorAlerts} />
      </section>

      {criticalAlerts.length > 0 && (
        <div className="shrink-0">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
            Critical for you today
          </h2>
          <div className="grid gap-2 lg:grid-cols-3">
            {criticalAlerts.slice(0, 3).map((alert) => (
              <CriticalAlertCard key={alert.id} alert={alert} />
            ))}
          </div>
        </div>
      )}

      <section className="grid h-full min-h-0 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="mb-2 inline-flex items-center rounded-md border border-soc-border bg-soc-bg px-3 py-1 text-xs text-soc-muted">
            Context: {profileContext.role} · {profileContext.sector} · {profileContext.stack}
          </div>
          <div className="relative min-h-0 flex-1">
            <div className="pointer-events-none absolute left-0 right-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,rgba(var(--soc-bg),1),rgba(var(--soc-bg),0))]" />
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 h-6 bg-[linear-gradient(to_top,rgba(var(--soc-bg),1),rgba(var(--soc-bg),0))]" />
            <div className="mt-3 h-full overflow-y-auto pb-4 pr-1">
              <ArticleFeed items={items} loading={loading} error={error} />
            </div>
          </div>
        </div>

        <div className="min-h-0">
          <MyNewsChatSidebar className="h-full" />
        </div>
      </section>
    </div>
  );
}
