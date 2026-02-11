import { useCallback, useEffect, useRef, useState } from "react";

import { acknowledgeAlert, getUserAlerts } from "../../services/api";
import type { UserAlertItem } from "../../types/api";

function bellColor(alerts: UserAlertItem[]) {
  const unacked = alerts.filter((alert) => !alert.acknowledged);
  if (unacked.length === 0) return "text-soc-muted";
  const maxSeverity = Math.max(...unacked.map((alert) => alert.severity));
  if (maxSeverity >= 8) return "text-soc-critical";
  return "text-soc-high";
}

export function AlertBell({ plan }: { plan: string }) {
  const [alerts, setAlerts] = useState<UserAlertItem[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isPremiumOrPro = plan === "premium" || plan === "pro";

  const load = useCallback(async () => {
    if (!isPremiumOrPro) return;
    try {
      const data = await getUserAlerts();
      setAlerts(data.alerts);
    } catch {
      // Silent fetch fallback.
    }
  }, [isPremiumOrPro]);

  useEffect(() => {
    void load();
    const interval = setInterval(() => {
      void load();
    }, 120_000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const onAck = async (id: string) => {
    await acknowledgeAlert(id);
    setAlerts((prev) =>
      prev.map((alert) => (alert.id === id ? { ...alert, acknowledged: true } : alert))
    );
  };

  const unreadCount = alerts.filter((alert) => !alert.acknowledged).length;
  if (!isPremiumOrPro) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative rounded-md border border-soc-border p-1.5 transition hover:bg-soc-accent-soft ${bellColor(alerts)}`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-4.5 w-4.5"
        >
          <path
            fillRule="evenodd"
            d="M10 2a6 6 0 0 0-6 6c0 1.887-.454 3.665-1.257 5.234a.75.75 0 0 0 .515 1.076 32.91 32.91 0 0 0 3.256.508 3.5 3.5 0 0 0 6.972 0 32.903 32.903 0 0 0 3.256-.508.75.75 0 0 0 .515-1.076A11.448 11.448 0 0 1 16 8a6 6 0 0 0-6-6ZM8.05 14.943a33.54 33.54 0 0 0 3.9 0 2 2 0 0 1-3.9 0Z"
            clipRule="evenodd"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-soc-critical text-[9px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-96 rounded-xl border border-soc-border bg-soc-card shadow-lg">
          <div className="border-b border-soc-border px-4 py-3">
            <h3 className="text-sm font-semibold text-soc-text">Threat Alerts</h3>
            <p className="text-[11px] text-soc-muted">{unreadCount} unresolved</p>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {alerts.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-soc-muted">No alerts</p>
            ) : (
              alerts.map((alert) => {
                const sevColor =
                  alert.severity >= 8
                    ? "text-soc-critical"
                    : alert.severity >= 5
                      ? "text-soc-high"
                      : "text-soc-muted";
                return (
                  <div
                    key={alert.id}
                    className={`border-b border-soc-border px-4 py-3 ${alert.acknowledged ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[10px] font-bold uppercase ${sevColor}`}>
                            {alert.severity >= 8
                              ? "CRITICAL"
                              : alert.severity >= 5
                                ? "HIGH"
                                : "MEDIUM"}
                          </span>
                          <span className="text-[10px] text-soc-muted">{alert.category}</span>
                        </div>
                        <p className="mt-0.5 text-sm font-medium leading-snug text-soc-text">{alert.title}</p>
                        <p className="mt-1 text-xs text-soc-muted">{alert.reason}</p>
                        <p className="mt-1 text-[11px] font-medium text-soc-accent">
                          {alert.recommended_action}
                        </p>
                      </div>
                    </div>
                    {!alert.acknowledged && (
                      <button
                        type="button"
                        onClick={() => void onAck(alert.id)}
                        className="mt-2 rounded-md border border-soc-border bg-soc-bg px-2.5 py-1 text-[11px] font-medium text-soc-text hover:bg-soc-accent-soft"
                      >
                        Mark as resolved
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
