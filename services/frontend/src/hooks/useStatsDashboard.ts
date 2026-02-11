import { useEffect, useState } from "react";
import { getOverviewStats, getTrends } from "../services/api";
import type { OverviewStats, TrendResponse } from "../types/api";

interface StatsDashboardState {
  overview: OverviewStats | null;
  trends: TrendResponse | null;
  loading: boolean;
  error: string | null;
}

export function useStatsDashboard(days = 30) {
  const [state, setState] = useState<StatsDashboardState>({
    overview: null,
    trends: null,
    loading: true,
    error: null
  });

  useEffect(() => {
    let active = true;

    const load = async () => {
      setState((prev) => ({ ...prev, loading: true, error: null }));

      try {
        const [overview, trends] = await Promise.all([
          getOverviewStats(),
          getTrends(days)
        ]);

        if (!active) return;
        setState({ overview, trends, loading: false, error: null });
      } catch (error) {
        if (!active) return;
        setState({
          overview: null,
          trends: null,
          loading: false,
          error: error instanceof Error ? error.message : "Unexpected error"
        });
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [days]);

  return state;
}
