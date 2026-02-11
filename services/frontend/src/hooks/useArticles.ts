import { useEffect, useState } from "react";
import { getArticles } from "../services/api";
import type { ArticleListResponse } from "../types/api";

interface UseArticlesParams {
  page: number;
  perPage: number;
  source: string;
  category: string;
  minSeverity: string;
}

interface ArticlesState {
  data: ArticleListResponse | null;
  loading: boolean;
  error: string | null;
}

export function useArticles(params: UseArticlesParams) {
  const [state, setState] = useState<ArticlesState>({
    data: null,
    loading: true,
    error: null
  });

  useEffect(() => {
    let active = true;

    const load = async () => {
      setState((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const data = await getArticles({
          page: params.page,
          perPage: params.perPage,
          source: params.source || undefined,
          category: params.category || undefined,
          minSeverity: params.minSeverity ? Number(params.minSeverity) : undefined
        });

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
  }, [
    params.category,
    params.minSeverity,
    params.page,
    params.perPage,
    params.source
  ]);

  return state;
}
