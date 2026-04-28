import { useState, useEffect, useCallback } from "react";
import type { ExcludedCompany } from "@aussie-job-seeker/core";

export interface ExcludedCompaniesState {
  companies: ExcludedCompany[];
  loading: boolean;
  error: string | null;
}

export function useExcludedCompanies(
  fetcher: () => Promise<ExcludedCompany[]>,
) {
  const [state, setState] = useState<ExcludedCompaniesState>({
    companies: [],
    loading: true,
    error: null,
  });

  const refresh = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const companies = await fetcher();
      setState({ companies, loading: false, error: null });
    } catch (err) {
      setState({
        companies: [],
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to load excluded companies",
      });
    }
  }, [fetcher]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { ...state, refresh };
}
