import type { CriticalAlert } from "../../types/api";

function severityColor(severity: number) {
  if (severity >= 8) {
    return {
      border: "border-soc-critical/60",
      bg: "bg-soc-critical/10",
      text: "text-soc-critical",
      label: "CRITICAL"
    };
  }
  if (severity >= 5) {
    return {
      border: "border-soc-high/60",
      bg: "bg-soc-high/10",
      text: "text-soc-high",
      label: "HIGH"
    };
  }
  return {
    border: "border-soc-accent/40",
    bg: "bg-soc-accent-soft/30",
    text: "text-soc-accent",
    label: "MEDIUM"
  };
}

export function CriticalAlertCard({ alert }: { alert: CriticalAlert }) {
  const colors = severityColor(alert.severity);

  return (
    <div className={`rounded-xl border-2 ${colors.border} ${colors.bg} p-3 shadow-panel`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full ${colors.bg} px-2 py-0.5 text-[10px] font-bold uppercase ${colors.text}`}
            >
              {colors.label}
            </span>
            <span className="text-[11px] text-soc-muted">{alert.source}</span>
          </div>
          <h3 className="mt-1.5 text-sm font-semibold leading-snug text-soc-text">{alert.title}</h3>
        </div>
        <span className="shrink-0 rounded-md border border-soc-border bg-soc-bg px-2 py-0.5 text-xs font-bold text-soc-text">
          {alert.severity}/10
        </span>
      </div>

      {alert.affected_stack.length > 0 && (
        <p className="mt-2 text-xs text-soc-muted">
          <span className="font-semibold text-soc-text">Affects:</span>{" "}
          {alert.affected_stack.join(", ")}
        </p>
      )}

      <p className="mt-1.5 text-xs leading-relaxed text-soc-muted">{alert.reason}</p>

      <div className="mt-2 rounded-md border border-soc-border bg-soc-bg px-2.5 py-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-soc-accent">
          Recommended action
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-soc-text">{alert.recommended_action}</p>
      </div>

      {alert.cves.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {alert.cves.slice(0, 3).map((cve) => (
            <span
              key={cve}
              className="rounded-full border border-soc-border bg-soc-bg px-2 py-0.5 font-mono text-[10px] text-soc-muted"
            >
              {cve}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
