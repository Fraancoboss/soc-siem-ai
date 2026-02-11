import { useEffect, useState } from "react";
import { getOverviewStats } from "../services/api";
import type { OverviewStats } from "../types/api";

interface DashboardState {
  data: OverviewStats | null;
  loading: boolean;
  error: string | null;
}

export function useDashboard() {
  const [state, setState] = useState<DashboardState>({
    data: null,
    loading: true,
    error: null
  });

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const data = await getOverviewStats();
        if (!active) return;
        setState({ data, loading: false, error: null });
      } catch (error) {
        if (!active) return;
        setState({
          data: null,
          loading: false,
          error: error instanceof Error ? error.message : "Unexpected error"
        });
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);

  return state;
}
