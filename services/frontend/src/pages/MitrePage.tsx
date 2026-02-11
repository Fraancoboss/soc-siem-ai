import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

import Panel from "../components/ui/Panel";
import { getMitreSummary } from "../services/api";
import type { MitreSummaryResponse } from "../types/api";

const CHART_GRID = "rgb(var(--soc-chart-grid))";
const CHART_TEXT = "rgb(var(--soc-chart-text))";
const CHART_PRIMARY = "rgb(var(--soc-accent))";
const CHART_SECONDARY = "rgb(var(--soc-low))";

export default function MitrePage() {
  const [data, setData] = useState<MitreSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [days] = useState(30);

  useEffect(() => {
    let active = true;
    setLoading(true);

    getMitreSummary(days)
      .then((response) => {
        if (active) setData(response);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [days]);

  const topTactic = data?.top_tactics[0];
  const topTechnique = data?.top_techniques[0];
  const totalTechniques =
    data?.top_techniques.reduce((sum, technique) => sum + technique.count, 0) ?? 0;

  const hasMitreData = useMemo(
    () => (data?.top_tactics.length ?? 0) > 0 || (data?.top_techniques.length ?? 0) > 0,
    [data]
  );

  return (
    <div className="grid h-full grid-rows-[auto_auto_minmax(0,1fr)_minmax(0,1fr)] gap-3 overflow-hidden">
      <header className="rounded-xl border border-soc-border bg-soc-card px-4 py-2 shadow-panel">
        <p className="text-xs uppercase tracking-[0.12em] text-soc-muted">MITRE Dashboard</p>
        <h1 className="mt-1 text-xl font-semibold text-soc-text">ATT&CK Intelligence Map</h1>
      </header>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="h-[72px] rounded-xl border border-soc-border bg-soc-card px-3 py-2 shadow-panel">
          <p className="text-[11px] uppercase tracking-[0.12em] text-soc-muted">Top tactic</p>
          <p className="mt-2 text-sm font-semibold text-soc-text">{topTactic?.name ?? "—"}</p>
        </div>
        <div className="h-[72px] rounded-xl border border-soc-border bg-soc-card px-3 py-2 shadow-panel">
          <p className="text-[11px] uppercase tracking-[0.12em] text-soc-muted">Top technique</p>
          <p className="mt-2 truncate text-sm font-semibold text-soc-text">
            {topTechnique ? `${topTechnique.id} ${topTechnique.name}` : "—"}
          </p>
        </div>
        <div className="h-[72px] rounded-xl border border-soc-border bg-soc-card px-3 py-2 shadow-panel">
          <p className="text-[11px] uppercase tracking-[0.12em] text-soc-muted">
            Technique hits (last {days}d)
          </p>
          <p className="mt-2 text-sm font-semibold text-soc-text">{totalTechniques}</p>
        </div>
      </div>

      <div className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-2">
        {loading ? (
          <div className="flex h-32 items-center justify-center rounded-xl border border-soc-border bg-soc-card text-sm text-soc-muted lg:col-span-2">
            Loading MITRE data...
          </div>
        ) : !data || !hasMitreData ? (
          <div className="flex h-32 items-center justify-center rounded-xl border border-soc-border bg-soc-card text-sm text-soc-muted lg:col-span-2">
            No MITRE data available yet
          </div>
        ) : (
          <>
            <Panel
              title="Top Tactics"
              tooltip="Most frequently observed MITRE ATT&CK tactics across analyzed threat intelligence. Higher counts indicate tactics that appear more often in current threats."
              className="h-full min-h-0 overflow-hidden"
              bodyClassName="h-full min-h-0"
            >
              <div className="h-[220px] min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.top_tactics.slice(0, 6)}
                    layout="vertical"
                    margin={{ left: 80, right: 16, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: CHART_TEXT }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fontSize: 11, fill: CHART_TEXT }}
                      width={75}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgb(var(--soc-card))",
                        border: "1px solid rgb(var(--soc-border))",
                        borderRadius: 8,
                        fontSize: 12,
                        color: "rgb(var(--soc-text))"
                      }}
                    />
                    <Bar dataKey="count" fill={CHART_PRIMARY} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel
              title="Top Techniques"
              tooltip="Most frequently mapped ATT&CK techniques. These represent specific adversary behaviors detected in recent threat intelligence."
              className="h-full min-h-0 overflow-hidden"
              bodyClassName="h-full min-h-0"
            >
              <div className="h-[220px] min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.top_techniques.slice(0, 6)}
                    layout="vertical"
                    margin={{ left: 80, right: 16, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: CHART_TEXT }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fontSize: 11, fill: CHART_TEXT }}
                      width={75}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgb(var(--soc-card))",
                        border: "1px solid rgb(var(--soc-border))",
                        borderRadius: 8,
                        fontSize: 12,
                        color: "rgb(var(--soc-text))"
                      }}
                    />
                    <Bar dataKey="count" fill={CHART_SECONDARY} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </>
        )}
      </div>

      <div className="min-h-0 overflow-hidden">
        <Panel
          title="Technique Details"
          tooltip="Detailed breakdown of the top 10 MITRE ATT&CK techniques with their official IDs. Use these IDs to look up mitigations in the MITRE knowledge base."
          className="h-full min-h-0 overflow-hidden"
          bodyClassName="h-full min-h-0"
        >
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-soc-muted">
              Loading MITRE data...
            </div>
          ) : !data || data.top_techniques.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-soc-muted">
              No MITRE data available yet
            </div>
          ) : (
            <div className="max-h-[200px] overflow-y-auto pb-1">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-soc-card text-xs uppercase text-soc-muted">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2 text-right">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top_techniques.slice(0, 10).map((technique) => (
                    <tr
                      key={technique.id}
                      className="border-t border-soc-border hover:bg-soc-table-row-hover/70"
                    >
                      <td className="px-3 py-2 font-mono text-xs text-soc-accent">{technique.id}</td>
                      <td className="px-3 py-2 text-soc-text">{technique.name}</td>
                      <td className="px-3 py-2 text-right text-soc-muted">{technique.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
