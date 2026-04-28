import { useState, useEffect, useCallback } from "react";
import type { SearchUrl } from "@aussie-job-seeker/core";

export interface SearchUrlState {
  urls: SearchUrl[];
  loading: boolean;
  error: string | null;
}

export function useSearchUrls(fetcher: () => Promise<SearchUrl[]>) {
  const [state, setState] = useState<SearchUrlState>({
    urls: [],
    loading: true,
    error: null,
  });

  const refresh = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const urls = await fetcher();
      setState({ urls, loading: false, error: null });
    } catch (err) {
      setState({
        urls: [],
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load URLs",
      });
    }
  }, [fetcher]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { ...state, refresh };
}
