import { useState, useEffect, useCallback } from "react";
import type { Job } from "@aussie-job-seeker/core";

export interface JobListState {
  jobs: Job[];
  loading: boolean;
  error: string | null;
}

export function useJobList(fetcher: () => Promise<Job[]>) {
  const [state, setState] = useState<JobListState>({
    jobs: [],
    loading: true,
    error: null,
  });

  const refresh = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const jobs = await fetcher();
      setState({ jobs, loading: false, error: null });
    } catch (err) {
      setState({
        jobs: [],
        loading: false,
        error: err instanceof Error ? err.message : "Failed to load jobs",
      });
    }
  }, [fetcher]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { ...state, refresh };
}
