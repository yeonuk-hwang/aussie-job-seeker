import { useState, useCallback, useEffect, useRef } from "react";
import { createCore, type Job, type JobSeekerCore } from "@job-seeker/core";
import { loadConfig } from "@job-seeker/config";

export type ViewMode = "list" | "preview";

export interface AppState {
  allJobs: Job[];
  filteredJobs: Job[];
  selectedIndex: number;
  scrollOffset: number;
  viewMode: ViewMode;
  showHelp: boolean;
  loading: boolean;
  error: string | null;
  notification: string | null;

  committedQuery: string;
  draftQuery: string;
  isSearchMode: boolean;
}

export function useAppState() {
  const [state, setState] = useState<AppState>({
    allJobs: [],
    filteredJobs: [],
    selectedIndex: 0,
    scrollOffset: 0,
    viewMode: "list",
    showHelp: false,
    loading: true,
    error: null,
    notification: null,
    committedQuery: "",
    draftQuery: "",
    isSearchMode: false,
  });

  const [core, setCore] = useState<JobSeekerCore | null>(null);
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    async function init() {
      try {
        const config = loadConfig();
        const c = createCore({ databasePath: config.database.path });
        setCore(c);
        const allJobs = await c.listJobs();
        const visible = allJobs.filter((j) => !j.is_filtered);
        setState((prev) => ({
          ...prev,
          allJobs,
          filteredJobs: visible,
          loading: false,
        }));
      } catch (err) {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Failed to load",
          loading: false,
        }));
      }
    }
    init();
  }, []);

  const VISIBLE_ROWS = Math.max(5, (process.stdout.rows || 24) - (state.viewMode === "preview" ? 7 : 5));

  function ensureVisible(selectedIndex: number, scrollOffset: number, filteredCount: number) {
    if (selectedIndex >= scrollOffset + VISIBLE_ROWS) {
      return selectedIndex - VISIBLE_ROWS + 1;
    }
    if (selectedIndex < scrollOffset) {
      return selectedIndex;
    }
    return scrollOffset;
  }

  const notify = useCallback((msg: string) => {
    setState((prev) => ({ ...prev, notification: msg }));
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    notifTimerRef.current = setTimeout(() => {
      setState((prev) => ({ ...prev, notification: null }));
    }, 3000);
  }, []);

  const filterJobs = useCallback((jobs: Job[], query: string): Job[] => {
    if (!query) return jobs.filter((j) => !j.is_filtered);
    const q = query.toLowerCase();
    return jobs.filter((j) => {
      if (j.is_filtered) return false;
      const fields = [j.position, j.company_name, j.platform, j.location_city, j.location_suburb, j.work_type, j.work_model, j.tech_stack].filter(Boolean).join(" ").toLowerCase();
      return fields.includes(q);
    });
  }, []);

  // Actions
  const enterSearchMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isSearchMode: true,
      draftQuery: prev.committedQuery,
    }));
  }, []);

  const commitSearch = useCallback(() => {
    setState((prev) => {
      const filtered = filterJobs(prev.allJobs, prev.draftQuery);
      return {
        ...prev,
        committedQuery: prev.draftQuery,
        filteredJobs: filtered,
        selectedIndex: 0,
        scrollOffset: 0,
        isSearchMode: false,
      };
    });
  }, [filterJobs]);

  const cancelSearch = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isSearchMode: false,
      draftQuery: prev.committedQuery,
    }));
  }, []);

  const updateDraft = useCallback((draft: string) => {
    setState((prev) => {
      const filtered = filterJobs(prev.allJobs, draft);
      return {
        ...prev,
        draftQuery: draft,
        filteredJobs: filtered,
        selectedIndex: 0,
        scrollOffset: 0,
      };
    });
  }, [filterJobs]);

  const moveDown = useCallback(() => {
    setState((prev) => {
      const next = Math.min(prev.filteredJobs.length - 1, prev.selectedIndex + 1);
      const offset = ensureVisible(next, prev.scrollOffset, prev.filteredJobs.length);
      return { ...prev, selectedIndex: next, scrollOffset: offset };
    });
  }, []);

  const moveUp = useCallback(() => {
    setState((prev) => {
      const next = Math.max(0, prev.selectedIndex - 1);
      const offset = ensureVisible(next, prev.scrollOffset, prev.filteredJobs.length);
      return { ...prev, selectedIndex: next, scrollOffset: offset };
    });
  }, []);

  const pageDown = useCallback(() => {
    setState((prev) => {
      const next = Math.min(prev.filteredJobs.length - 1, prev.selectedIndex + VISIBLE_ROWS);
      const offset = ensureVisible(next, prev.scrollOffset, prev.filteredJobs.length);
      return { ...prev, selectedIndex: next, scrollOffset: offset };
    });
  }, []);

  const pageUp = useCallback(() => {
    setState((prev) => {
      const next = Math.max(0, prev.selectedIndex - VISIBLE_ROWS);
      const offset = ensureVisible(next, prev.scrollOffset, prev.filteredJobs.length);
      return { ...prev, selectedIndex: next, scrollOffset: offset };
    });
  }, []);

  const goToTop = useCallback(() => {
    setState((prev) => ({ ...prev, selectedIndex: 0, scrollOffset: 0 }));
  }, []);

  const goToBottom = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedIndex: Math.max(0, prev.filteredJobs.length - 1),
      scrollOffset: Math.max(0, prev.filteredJobs.length - VISIBLE_ROWS),
    }));
  }, []);

  const togglePreview = useCallback(() => {
    setState((prev) => {
      const nextMode = prev.viewMode === "preview" ? "list" : "preview";
      const rows = Math.max(5, (process.stdout.rows || 24) - (nextMode === "preview" ? 7 : 5));
      const maxOffset = Math.max(0, prev.filteredJobs.length - rows);
      const newOffset = Math.min(prev.scrollOffset, maxOffset);
      return { ...prev, viewMode: nextMode, scrollOffset: newOffset };
    });
  }, []);

  const toggleHelp = useCallback(() => {
    setState((prev) => ({ ...prev, showHelp: !prev.showHelp }));
  }, []);

  const refreshJobs = useCallback(async () => {
    if (!core) return;
    try {
      const allJobs = await core.listJobs();
      setState((prev) => {
        const filtered = filterJobs(allJobs, prev.committedQuery);
        return { ...prev, allJobs, filteredJobs: filtered };
      });
    } catch {
      // ignore
    }
  }, [core, filterJobs]);

  const markAsApplied = useCallback(async () => {
    if (!core) return;
    const job = state.filteredJobs[state.selectedIndex];
    if (!job) return;
    try {
      await (core as any).jobService.markAsApplied(job.id);
      notify(`✓ Marked #${job.id} as applied`);
      await refreshJobs();
    } catch (err) {
      notify(`✗ Failed: ${err}`);
    }
  }, [core, state.selectedIndex, state.filteredJobs, refreshJobs, notify]);

  const unmarkApplied = useCallback(async () => {
    if (!core) return;
    const job = state.filteredJobs[state.selectedIndex];
    if (!job) return;
    try {
      await (core as any).jobService.unmarkApplied(job.id);
      notify(`✓ Unmarked #${job.id}`);
      await refreshJobs();
    } catch (err) {
      notify(`✗ Failed: ${err}`);
    }
  }, [core, state.selectedIndex, state.filteredJobs, refreshJobs, notify]);

  const copyDescription = useCallback(async () => {
    const job = state.filteredJobs[state.selectedIndex];
    if (!job || !job.raw_detail) {
      notify("No description available");
      return;
    }
    try {
      const { execSync } = await import("child_process");
      const cmd = process.platform === "darwin" ? "pbcopy" : process.platform === "win32" ? "clip" : "xclip -selection clipboard";
      execSync(cmd, { input: job.raw_detail });
      notify(`✓ Copied #${job.id} description`);
    } catch {
      notify("✗ Clipboard not available");
    }
  }, [state.selectedIndex, state.filteredJobs, notify]);

  const openUrl = useCallback(() => {
    const job = state.filteredJobs[state.selectedIndex];
    if (!job) return;
    const { spawn } = require("child_process");
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "start" : "xdg-open";
    spawn(cmd, [job.url], { detached: true, stdio: "ignore" }).unref();
    notify(`Opened #${job.id}`);
  }, [state.selectedIndex, state.filteredJobs, notify]);

  const selectIndex = useCallback((index: number) => {
    setState((prev) => {
      const next = Math.max(0, Math.min(prev.filteredJobs.length - 1, index));
      const offset = ensureVisible(next, prev.scrollOffset, prev.filteredJobs.length);
      return { ...prev, selectedIndex: next, scrollOffset: offset };
    });
  }, []);

  return {
    state,
    setState,
    core,
    VISIBLE_ROWS,
    notify,
    enterSearchMode,
    commitSearch,
    cancelSearch,
    updateDraft,
    moveDown,
    moveUp,
    pageDown,
    pageUp,
    goToTop,
    goToBottom,
    togglePreview,
    toggleHelp,
    markAsApplied,
    unmarkApplied,
    copyDescription,
    openUrl,
    selectIndex,
  };
}