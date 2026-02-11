import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import Panel from "../components/ui/Panel";
import SeverityBadge from "../components/ui/SeverityBadge";
import { InfoTooltip } from "../components/ui/InfoTooltip";
import { useAuth } from "../context/AuthContext";
import {
  getAIBenchmarksDashboard,
  getDashboardAlerts,
  getHardwarePricesDashboard,
  getMitreSummary,
  getThreatPostureDashboard
} from "../services/api";
import type {
  AIBenchmarkPoint,
  AIBenchmarksResponse,
  DashboardAlertsResponse,
  DashboardNamedCount,
  HardwarePricesResponse,
  MitreSummaryResponse,
  ThreatPostureResponse
} from "../types/api";

type DashboardTab = "threat" | "ai" | "hardware";
type TrendDirection = "up" | "down" | "flat";
type SocThreatLevel = "CRITICAL" | "ELEVATED" | "NORMAL";

const TAB_LABELS: Record<DashboardTab, string> = {
  threat: "Threat Posture Overview",
  ai: "AI Benchmarks",
  hardware: "Hardware Supply Chain Prices"
};

const CHART_GRID_COLOR = "rgb(var(--soc-chart-grid))";
const CHART_TICK_COLOR = "rgb(var(--soc-chart-text))";
const CHART_PRIMARY_COLOR = "rgb(var(--soc-accent))";
const CHART_SECONDARY_COLOR = "rgb(var(--soc-low))";
const CHART_TERTIARY_COLOR = "rgb(var(--soc-high))";
const SOC_STATUS_TOOLTIP =
  "This status reflects the global threat landscape based on active exploits, high-risk vulnerabilities and attacker activity. It is not a direct assessment of your internal systems.";

function ChartContainer({ children }: { children: ReactNode }) {
  return <div className="h-full min-h-0 overflow-hidden">{children}</div>;
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-soc-border bg-soc-bg p-4 text-sm text-soc-muted">
      {message}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  tone = "default"
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "accent";
}) {
  return (
    <div
      className={`flex h-[72px] flex-col justify-between rounded-lg border px-3 py-2 ${
        tone === "accent"
          ? "border-soc-accent/70 bg-soc-accent-soft/40"
          : "border-soc-border bg-soc-card"
      }`}
    >
      <p className="text-[11px] uppercase tracking-[0.12em] text-soc-muted">{label}</p>
      <div>
        <p className="text-xl font-semibold leading-tight text-soc-text">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-soc-muted">{hint}</p>}
      </div>
    </div>
  );
}

function resolveSocThreatLevel(alertScores: number[]): SocThreatLevel {
  const maxScore = alertScores.length ? Math.max(...alertScores) : 0;
  if (maxScore >= 8) return "CRITICAL";
  if (maxScore >= 6) return "ELEVATED";
  return "NORMAL";
}

function SocStatusBanner({
  alertScores,
  highRiskCount,
  avgEpss,
  topVendor
}: {
  alertScores: number[];
  highRiskCount: number;
  avgEpss: number | null;
  topVendor: string | null | undefined;
}) {
  const level = resolveSocThreatLevel(alertScores);

  const styles: Record<SocThreatLevel, { shell: string; tone: string; message: string }> = {
    CRITICAL: {
      shell: "border-soc-critical/50 bg-soc-critical/10",
      tone: "text-soc-critical",
      message: "Threat level: CRITICAL — Multiple high-risk vulnerabilities actively exploited."
    },
    ELEVATED: {
      shell: "border-soc-high/50 bg-soc-high/10",
      tone: "text-soc-high",
      message: "Threat level: ELEVATED — Several high-risk vulnerabilities detected."
    },
    NORMAL: {
      shell: "border-soc-accent/45 bg-soc-accent-soft/35",
      tone: "text-soc-accent",
      message: "Threat level: NORMAL — No unusual exploitation activity."
    }
  };

  const status = styles[level];

  return (
    <div className={`mb-2 flex h-[68px] w-full items-center justify-between rounded-lg border px-3 ${status.shell}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className={`text-xs font-semibold uppercase tracking-[0.08em] ${status.tone}`}>
            SOC Status
          </p>
          <InfoTooltip text={SOC_STATUS_TOOLTIP} />
        </div>
        <p className="truncate text-sm text-soc-text">{status.message}</p>
      </div>
      <div className="ml-4 hidden shrink-0 grid-cols-3 gap-3 sm:grid">
        <div className="rounded-md border border-soc-border/70 bg-soc-card/65 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-[0.08em] text-soc-muted">High-risk KEV</p>
          <p className="text-sm font-semibold text-soc-text">{highRiskCount}</p>
        </div>
        <div className="rounded-md border border-soc-border/70 bg-soc-card/65 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-[0.08em] text-soc-muted">Avg EPSS</p>
          <p className="text-sm font-semibold text-soc-text">{formatNumber(avgEpss, 2)}</p>
        </div>
        <div className="rounded-md border border-soc-border/70 bg-soc-card/65 px-2 py-1.5">
          <p className="text-[10px] uppercase tracking-[0.08em] text-soc-muted">Top vendor</p>
          <p className="truncate text-sm font-semibold text-soc-text">{topVendor ?? "n/a"}</p>
        </div>
      </div>
    </div>
  );
}

function formatNumber(value: number | null | undefined, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  return value.toFixed(digits);
}

function formatDateLabel(raw: string) {
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return `${String(date.getUTCMonth() + 1).padStart(2, "0")}/${String(
    date.getUTCDate()
  ).padStart(2, "0")}`;
}

function formatDateTime(raw: string | null | undefined) {
  if (!raw) return "n/a";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString();
}

function formatRelativeTime(raw: string | null | undefined) {
  if (!raw) return "n/a";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  const diffMs = Date.now() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return "<1h";
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d`;
}

function parseBucketRange(name: string) {
  const match = name.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (Number.isNaN(min) || Number.isNaN(max)) return null;
  return { min, max };
}

function computeAverageEpss(buckets: DashboardNamedCount[]) {
  let totalCount = 0;
  let weightedSum = 0;

  for (const bucket of buckets) {
    const range = parseBucketRange(bucket.name);
    if (!range) continue;
    const midpoint = (range.min + range.max) / 2;
    totalCount += bucket.count;
    weightedSum += midpoint * bucket.count;
  }

  if (totalCount === 0) return null;
  return weightedSum / totalCount;
}

function normalizeDateOnly(raw: string) {
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString();
  }
  return raw;
}

function latestSeriesValue(series: { points: Array<{ value: number }> } | undefined) {
  if (!series || series.points.length === 0) return undefined;
  return series.points[series.points.length - 1].value;
}

function parseDateValue(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const timestamp = new Date(raw).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function latestSeriesDate(series: HardwarePricesResponse["series"]) {
  const latestTimestamp = series
    .flatMap((item) => item.points)
    .map((point) => parseDateValue(point.date))
    .filter((value): value is number => value !== null)
    .reduce<number | null>((current, value) => {
      if (current === null) return value;
      return value > current ? value : current;
    }, null);

  if (latestTimestamp === null) return "n/a";
  return new Date(latestTimestamp).toLocaleDateString();
}

function getTrendDirection(values: number[]) {
  if (values.length < 2) return { direction: "flat" as TrendDirection, delta: 0 };
  const first = values[0];
  const last = values[values.length - 1];
  const delta = last - first;
  if (delta > 0.001) return { direction: "up" as TrendDirection, delta };
  if (delta < -0.001) return { direction: "down" as TrendDirection, delta };
  return { direction: "flat" as TrendDirection, delta: 0 };
}

function renderModelsBarChart(models: AIBenchmarkPoint[], color: string) {
  return (
    <ChartContainer>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={models}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
          <XAxis
            dataKey="model"
            tick={{ fontSize: 10, fill: CHART_TICK_COLOR }}
            interval={0}
            angle={-18}
            height={84}
          />
          <YAxis tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} />
          <Tooltip />
          <Bar dataKey="elo" fill={color} radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default function DashboardPage() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<DashboardTab>("threat");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [threatData, setThreatData] = useState<ThreatPostureResponse | null>(null);
  const [aiData, setAiData] = useState<AIBenchmarksResponse | null>(null);
  const [hardwareData, setHardwareData] = useState<HardwarePricesResponse | null>(null);
  const [alertsData, setAlertsData] = useState<DashboardAlertsResponse | null>(null);
  const [mitreData, setMitreData] = useState<MitreSummaryResponse | null>(null);

  useEffect(() => {
    if (searchParams.get("billing") !== "success") return;
    void (async () => {
      await refreshUser();
      navigate("/dashboard", { replace: true });
    })();
  }, [navigate, refreshUser, searchParams]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [threat, ai, hardware, alerts, mitre] = await Promise.all([
          getThreatPostureDashboard(30),
          getAIBenchmarksDashboard(),
          getHardwarePricesDashboard("120m"),
          getDashboardAlerts(),
          getMitreSummary(30)
        ]);

        if (!active) return;
        setThreatData(threat);
        setAiData(ai);
        setHardwareData(hardware);
        setAlertsData(alerts);
        setMitreData(mitre);
      } catch (err) {
        if (!active) return;
        setThreatData(null);
        setAiData(null);
        setHardwareData(null);
        setAlertsData(null);
        setMitreData(null);
        setError(err instanceof Error ? err.message : "Failed to load dashboard data");
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  const alerts = useMemo(() => alertsData?.alerts ?? [], [alertsData]);

  const threatAverageEpss = useMemo(() => {
    if (!threatData) return null;
    return computeAverageEpss(threatData.epss_buckets);
  }, [threatData]);

  const aiOpenModels = useMemo(
    () =>
      (aiData?.top_models ?? [])
        .filter((model) => model.type === "open")
        .sort((a, b) => b.elo - a.elo),
    [aiData]
  );

  const aiClosedModels = useMemo(
    () =>
      (aiData?.top_models ?? [])
        .filter((model) => model.type === "closed")
        .sort((a, b) => b.elo - a.elo),
    [aiData]
  );

  const aiOpenTop5 = useMemo(() => aiOpenModels.slice(0, 5), [aiOpenModels]);
  const aiClosedTop5 = useMemo(() => aiClosedModels.slice(0, 5), [aiClosedModels]);

  const aiTrendModels = useMemo(() => {
    if (!aiData) return [] as string[];
    return Array.from(new Set(aiData.elo_trend.map((item) => item.model)));
  }, [aiData]);

  const aiTrendData = useMemo(() => {
    if (!aiData) return [] as Array<Record<string, string | number>>;
    const byDate = new Map<string, Record<string, string | number>>();
    for (const point of aiData.elo_trend) {
      const current = byDate.get(point.date) ?? { date: point.date };
      current[point.model] = point.elo;
      byDate.set(point.date, current);
    }
    return Array.from(byDate.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );
  }, [aiData]);

  const hardwareSeries = useMemo(() => {
    const series = hardwareData?.series ?? [];
    const semiconductor =
      series.find((item) => item.series_key.includes("semiconductor")) ??
      series.find((item) => item.series_key.includes("fred"));
    const memory =
      series.find((item) => item.series_key.includes("memory")) ??
      series.find((item) => item.series_key.includes("trendforce"));

    const combinedMap = new Map<string, { sum: number; count: number }>();
    if (semiconductor && semiconductor.points.length > 0) {
      const base = semiconductor.points[0].value;
      for (const point of semiconductor.points) {
        const normalized = (point.value / base) * 100;
        const current = combinedMap.get(point.date) ?? { sum: 0, count: 0 };
        current.sum += normalized;
        current.count += 1;
        combinedMap.set(point.date, current);
      }
    }
    if (memory && memory.points.length > 0) {
      const base = memory.points[0].value;
      for (const point of memory.points) {
        const normalized = (point.value / base) * 100;
        const current = combinedMap.get(point.date) ?? { sum: 0, count: 0 };
        current.sum += normalized;
        current.count += 1;
        combinedMap.set(point.date, current);
      }
    }

    const combined = Array.from(combinedMap.entries())
      .map(([date, value]) => ({ date, value: value.sum / value.count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      semiconductor,
      memory,
      combined
    };
  }, [hardwareData]);

  const latestSemiconductor = latestSeriesValue(hardwareSeries.semiconductor);
  const latestMemory = latestSeriesValue(hardwareSeries.memory);
  const semiconductorPoints = hardwareSeries.semiconductor?.points ?? [];
  const lastTwoSemiconductor = semiconductorPoints.slice(-2);
  const trendDirection =
    lastTwoSemiconductor.length < 2
      ? "N/A"
      : lastTwoSemiconductor[1].value > lastTwoSemiconductor[0].value
        ? "↑ Up"
        : lastTwoSemiconductor[1].value < lastTwoSemiconductor[0].value
          ? "↓ Down"
          : "→ Flat";

  const activeTabSync = useMemo(() => {
    if (activeTab === "threat") return threatData?.last_sync_at ?? null;
    if (activeTab === "ai") return aiData?.last_sync_at ?? null;
    return hardwareData?.last_sync_at ?? null;
  }, [activeTab, aiData?.last_sync_at, hardwareData?.last_sync_at, threatData?.last_sync_at]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm text-soc-muted">Loading dashboard metrics...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="rounded-lg border border-soc-critical/20 bg-soc-critical/10 p-4 text-sm text-soc-critical">
          Failed to load dashboard data: {error}
        </p>
      </div>
    );
  }

  return (
    <div className="grid h-full grid-rows-[auto_auto_minmax(0,1fr)] gap-2 overflow-hidden">
      <header className="rounded-xl border border-soc-border bg-soc-card px-4 py-2 shadow-panel">
        <SocStatusBanner
          alertScores={alerts.map((alert) => alert.score)}
          highRiskCount={threatData?.high_risk_count ?? 0}
          avgEpss={threatAverageEpss}
          topVendor={threatData?.top_affected_vendor}
        />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">Blue Team Dashboard</p>
            <h1 className="mt-0.5 text-xl font-semibold text-soc-text">SOC command center</h1>
          </div>
          <p className="text-xs text-soc-muted">Last updated: {formatDateTime(activeTabSync)}</p>
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(TAB_LABELS) as DashboardTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
              activeTab === tab
                ? "bg-soc-accent text-white"
                : "border border-soc-border bg-soc-card text-soc-text hover:bg-soc-accent-soft"
            }`}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      <section className="min-h-0 overflow-hidden">
        {activeTab === "threat" && (
          <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-2 overflow-y-auto pb-4 pr-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              <KpiCard
                label="Total KEV entries"
                value={String(threatData?.kev_total ?? 0)}
                tone="accent"
              />
              <KpiCard
                label="High-risk KEV"
                value={String(threatData?.high_risk_count ?? 0)}
              />
              <KpiCard
                label="Avg EPSS"
                value={formatNumber(threatAverageEpss, 2)}
              />
              <KpiCard
                label="Top vendor"
                value={threatData?.top_affected_vendor ?? "n/a"}
              />
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-2 lg:grid-cols-2">
              <Panel
                title="Active Threat Alerts"
                tooltip="Top high-priority threats from recent intelligence. Alerts are scored by severity, CVEs, profile relevance, KEV status, and EPSS risk."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                <div className="flex h-full min-h-0 flex-col gap-2">
                  <p className="text-xs text-soc-muted">
                    External threat intelligence relevant to your profile.
                  </p>
                  {alerts.length === 0 ? (
                    <div className="min-h-0 flex-1">
                      <EmptyState message="No high-priority threats detected." />
                    </div>
                  ) : (
                    <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-soc-border bg-soc-card">
                      <div className="h-full min-h-0 overflow-y-auto pb-3">
                        <table className="min-w-full text-sm">
                          <thead className="sticky top-0 z-10 bg-soc-card">
                            <tr className="border-b border-soc-border text-left text-xs uppercase tracking-[0.08em] text-soc-muted">
                              <th className="px-3 py-2">Severity</th>
                              <th className="px-3 py-2">Title</th>
                              <th className="px-3 py-2">Category</th>
                              <th className="px-3 py-2">CVEs</th>
                              <th className="px-3 py-2">Source</th>
                              <th className="px-3 py-2">Time</th>
                            </tr>
                          </thead>
                          <tbody>
                            {alerts.map((alert) => (
                              <tr key={alert.id} className="border-b border-soc-border/60 hover:bg-soc-table-row-hover/70">
                                <td className="px-3 py-2"><SeverityBadge score={alert.severity} /></td>
                                <td className="max-w-[320px] truncate px-3 py-2 text-soc-text" title={alert.title}>{alert.title}</td>
                                <td className="px-3 py-2 text-soc-muted">{alert.category}</td>
                                <td className="max-w-[180px] truncate px-3 py-2 text-soc-muted" title={alert.cves.join(", ") || "-"}>
                                  {alert.cves.length ? alert.cves.join(", ") : "-"}
                                </td>
                                <td className="px-3 py-2 text-soc-muted">{alert.source}</td>
                                <td className="px-3 py-2 text-soc-muted">{formatRelativeTime(alert.published_at)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </Panel>

              <Panel
                title="KEV Timeline"
                tooltip="Timeline of newly added KEV entries. Spikes usually indicate increased observed exploitation activity."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                {!threatData || threatData.kev_trend.length === 0 ? (
                  <EmptyState message="No KEV trend data available yet." />
                ) : (
                  <ChartContainer>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={threatData.kev_trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: CHART_TICK_COLOR }}
                          tickFormatter={formatDateLabel}
                        />
                        <YAxis tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} allowDecimals={false} />
                        <Tooltip labelFormatter={formatDateLabel} />
                        <Line type="monotone" dataKey="value" stroke={CHART_PRIMARY_COLOR} strokeWidth={2.2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                )}
              </Panel>
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-2 lg:grid-cols-2">
              <Panel
                title="MITRE ATT&CK Activity"
                tooltip="Most frequent ATT&CK tactics and techniques identified in recent analyzed articles."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                <div className="flex h-full min-h-0 flex-col gap-2">
                  <p className="text-xs text-soc-muted">
                    Most common attacker tactics and techniques observed in recent threats.
                  </p>
                  {!mitreData || (mitreData.top_tactics.length === 0 && mitreData.top_techniques.length === 0) ? (
                    <div className="min-h-0 flex-1">
                      <EmptyState message="No MITRE mappings available yet." />
                    </div>
                  ) : (
                    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 md:grid-cols-2">
                      <div className="min-h-0 overflow-hidden rounded-lg border border-soc-border bg-soc-bg/40 p-2">
                        <p className="mb-1 text-xs uppercase tracking-[0.1em] text-soc-muted">Top Tactics</p>
                        <ChartContainer>
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={mitreData.top_tactics.slice(0, 6)}>
                              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                              <XAxis dataKey="id" tick={{ fontSize: 10, fill: CHART_TICK_COLOR }} />
                              <YAxis tick={{ fontSize: 10, fill: CHART_TICK_COLOR }} allowDecimals={false} />
                              <Tooltip
                                labelFormatter={(value, payload) => {
                                  const item = payload?.[0]?.payload as { id?: string; name?: string } | undefined;
                                  return item?.name ? `${item.name} (${item.id})` : String(value);
                                }}
                                formatter={(value) => [value, "count"]}
                              />
                              <Bar dataKey="count" fill={CHART_PRIMARY_COLOR} radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </ChartContainer>
                      </div>
                      <div className="min-h-0 overflow-hidden rounded-lg border border-soc-border bg-soc-bg/40 p-2">
                        <p className="mb-1 text-xs uppercase tracking-[0.1em] text-soc-muted">Top Techniques</p>
                        <ChartContainer>
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={mitreData.top_techniques.slice(0, 6)}>
                              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                              <XAxis dataKey="id" tick={{ fontSize: 10, fill: CHART_TICK_COLOR }} />
                              <YAxis tick={{ fontSize: 10, fill: CHART_TICK_COLOR }} allowDecimals={false} />
                              <Tooltip
                                labelFormatter={(value, payload) => {
                                  const item = payload?.[0]?.payload as { id?: string; name?: string } | undefined;
                                  return item?.name ? `${item.name} (${item.id})` : String(value);
                                }}
                                formatter={(value) => [value, "count"]}
                              />
                              <Bar dataKey="count" fill={CHART_SECONDARY_COLOR} radius={[6, 6, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </ChartContainer>
                      </div>
                    </div>
                  )}
                </div>
              </Panel>

              <Panel
                title="Top Vendors by KEV count"
                tooltip="Vendors with the most vulnerabilities in the KEV catalog."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                {!threatData || threatData.top_vendors.length === 0 ? (
                  <EmptyState message="No vendor ranking available yet." />
                ) : (
                  <div className="h-full min-h-0 overflow-hidden rounded-xl border border-soc-border bg-soc-card">
                    <div className="h-full min-h-0 overflow-y-auto pb-3">
                      <table className="min-w-full text-sm">
                        <thead className="sticky top-0 z-10 bg-soc-card">
                          <tr className="border-b border-soc-border text-left text-xs uppercase tracking-[0.08em] text-soc-muted">
                            <th className="px-3 py-2">Vendor</th>
                            <th className="px-3 py-2">KEV Count</th>
                          </tr>
                        </thead>
                        <tbody>
                          {threatData.top_vendors.slice(0, 12).map((vendor) => (
                            <tr key={vendor.name} className="border-b border-soc-border/60 hover:bg-soc-table-row-hover/70">
                              <td className="px-3 py-2 text-soc-text">{vendor.name}</td>
                              <td className="px-3 py-2 text-soc-muted">{vendor.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </Panel>
            </div>
          </div>
        )}

        {activeTab === "ai" && (
          <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-2 overflow-y-auto pb-4 pr-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              <KpiCard label="Closed top model" value={aiClosedModels[0]?.model ?? "n/a"} tone="accent" />
              <KpiCard label="Open top model" value={aiOpenModels[0]?.model ?? "n/a"} />
              <KpiCard label="Open models" value={String(aiOpenModels.length)} />
              <KpiCard label="Closed models" value={String(aiClosedModels.length)} />
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-2 lg:grid-cols-2">
              <Panel
                title="Closed Models (API)"
                tooltip="Reference scores for closed-source hosted models used as external benchmark anchors."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                {aiClosedTop5.length === 0
                  ? <EmptyState message="No closed-model benchmark data available." />
                  : renderModelsBarChart(aiClosedTop5, CHART_TERTIARY_COLOR)}
              </Panel>

              <Panel
                title="Open Models (Self-Hosted)"
                tooltip="Scores for open models suitable for self-hosted SOC workflows."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                {aiOpenTop5.length === 0
                  ? <EmptyState message="No open-model benchmark data available." />
                  : renderModelsBarChart(aiOpenTop5, CHART_PRIMARY_COLOR)}
              </Panel>
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-2 lg:grid-cols-2">
              <Panel
                title="ELO Trend (Top Models)"
                tooltip="Historical trend of top open models based on daily benchmark snapshots."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                {aiTrendData.length < 3 ? (
                  <EmptyState message="Not enough historical data yet. Daily benchmark snapshots will populate this chart." />
                ) : (
                  <ChartContainer>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={aiTrendData}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: CHART_TICK_COLOR }}
                          tickFormatter={formatDateLabel}
                        />
                        <YAxis tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} />
                        <Tooltip labelFormatter={(value) => normalizeDateOnly(String(value))} />
                        <Legend />
                        {aiTrendModels.map((model, index) => (
                          <Line
                            key={model}
                            type="monotone"
                            dataKey={model}
                            name={model}
                            stroke={index % 2 === 0 ? CHART_PRIMARY_COLOR : CHART_SECONDARY_COLOR}
                            strokeWidth={2}
                            dot={false}
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                )}
              </Panel>

              <Panel
                title="Model Snapshot Table"
                tooltip="Current ranking view with model type, size hint, and license for quick operational selection."
                className="h-full min-h-0 overflow-hidden"
                bodyClassName="h-full min-h-0"
              >
                {!aiData || aiData.top_models.length === 0 ? (
                  <EmptyState message="No model snapshot available yet." />
                ) : (
                  <div className="h-full min-h-0 overflow-hidden rounded-xl border border-soc-border bg-soc-card">
                    <div className="h-full min-h-0 overflow-y-auto pb-3">
                      <table className="min-w-full text-[13px]">
                        <thead className="sticky top-0 z-10 bg-soc-card">
                          <tr className="border-b border-soc-border text-left text-xs uppercase tracking-[0.08em] text-soc-muted">
                            <th className="px-3 py-2">Model</th>
                            <th className="px-3 py-2">ELO</th>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Size</th>
                            <th className="px-3 py-2">License</th>
                          </tr>
                        </thead>
                        <tbody>
                          {aiData.top_models
                            .slice()
                            .sort((a, b) => b.elo - a.elo)
                            .slice(0, 15)
                            .map((model) => (
                              <tr key={`${model.type}-${model.model}`} className="border-b border-soc-border/60 hover:bg-soc-table-row-hover/70">
                                <td className="px-3 py-3 font-medium text-soc-text">{model.model}</td>
                                <td className="px-3 py-3 text-soc-muted">{model.elo.toFixed(2)}</td>
                                <td className="px-3 py-3 text-soc-muted">{model.type}</td>
                                <td className="px-3 py-3 text-soc-muted">{model.size ?? "-"}</td>
                                <td className="px-3 py-3 text-soc-muted">{model.license ?? "-"}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </Panel>
            </div>
          </div>
        )}

        {activeTab === "hardware" && (
          <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-2 overflow-y-auto pb-4 pr-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              <KpiCard label="Semiconductor index" value={formatNumber(latestSemiconductor, 2)} tone="accent" />
              <KpiCard label="Memory index" value={formatNumber(latestMemory, 2)} />
              <KpiCard label="Trend (Semiconductor)" value={trendDirection} />
              <KpiCard label="Latest data point" value={latestSeriesDate(hardwareData?.series ?? [])} />
              {hardwareData?.last_sync_at && (
                <p className="col-span-full text-right text-[11px] text-soc-muted">
                  Last synced: {new Date(hardwareData.last_sync_at).toLocaleDateString()}
                </p>
              )}
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-2 lg:grid-cols-2">
              <Panel title="Semiconductor Price Trend" className="h-full min-h-0 overflow-hidden" bodyClassName="h-full min-h-0">
                {!hardwareSeries.semiconductor || hardwareSeries.semiconductor.points.length === 0 ? (
                  <EmptyState message="No data available yet" />
                ) : (
                  <ChartContainer>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={hardwareSeries.semiconductor.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} tickFormatter={formatDateLabel} />
                        <YAxis tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} />
                        <Tooltip labelFormatter={formatDateLabel} />
                        <Line type="monotone" dataKey="value" stroke={CHART_PRIMARY_COLOR} strokeWidth={2.2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                )}
              </Panel>

              <Panel title="Memory Price Trend" className="h-full min-h-0 overflow-hidden" bodyClassName="h-full min-h-0">
                {!hardwareSeries.memory || hardwareSeries.memory.points.length === 0 ? (
                  <EmptyState message="No data available yet" />
                ) : (
                  <ChartContainer>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={hardwareSeries.memory.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} tickFormatter={formatDateLabel} />
                        <YAxis tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} />
                        <Tooltip labelFormatter={formatDateLabel} />
                        <Line type="monotone" dataKey="value" stroke={CHART_SECONDARY_COLOR} strokeWidth={2.2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                )}
              </Panel>
            </div>

            <div className="mb-2 min-h-0 overflow-hidden">
              <Panel title="Combined Trend" className="h-full min-h-0 overflow-hidden" bodyClassName="h-full min-h-0">
                {hardwareSeries.combined.length === 0 ? (
                  <EmptyState message="No data available yet" />
                ) : (
                  <ChartContainer>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={hardwareSeries.combined}>
                        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_COLOR} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} tickFormatter={formatDateLabel} />
                        <YAxis tick={{ fontSize: 11, fill: CHART_TICK_COLOR }} />
                        <Tooltip labelFormatter={(value) => normalizeDateOnly(String(value))} />
                        <Line type="monotone" dataKey="value" stroke={CHART_TERTIARY_COLOR} strokeWidth={2.2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                )}
              </Panel>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
