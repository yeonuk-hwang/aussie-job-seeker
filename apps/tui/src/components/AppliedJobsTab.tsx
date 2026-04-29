import { useState, useCallback, forwardRef, useImperativeHandle, useEffect, useMemo } from "react";
import { useCore } from "../context/CoreContext.js";
import { useJobList } from "../hooks/useJobList.js";
import { JobTable } from "./JobTable.js";
import { COLORS } from "../lib/constants.js";
import { fuzzySearchAppliedJobs } from "../lib/fuzzySearch.js";
import type { Job, BothGenerationResult } from "@aussie-job-seeker/core";

export interface AppliedJobsTabHandle {
  getSelectedJob: () => Job | null;
  openUrl: () => void;
  generateBoth: () => Promise<BothGenerationResult | null>;
  moveDown: () => void;
  moveUp: () => void;
  pageDown: (pageSize: number) => void;
  pageUp: (pageSize: number) => void;
  goToTop: () => void;
  goToBottom: () => void;
  refresh: () => Promise<void>;
}

interface AppliedJobsTabProps {
  searchQuery: string;
  onNotification: (msg: string) => void;
}

export const AppliedJobsTab = forwardRef<AppliedJobsTabHandle, AppliedJobsTabProps>(
  function AppliedJobsTab({ searchQuery, onNotification }, ref) {
    const core = useCore();
    const { jobs, loading, error, refresh } = useJobList(
      useCallback(() => core.jobApplications.listAppliedJobs(), [core]),
    );
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [statusMap, setStatusMap] = useState<Map<number, string>>(new Map());

    // Fetch statuses for all applied jobs
    useEffect(() => {
      const fetchStatuses = async () => {
        const map = new Map<number, string>();
        for (const job of jobs) {
          if (job.id) {
            try {
              const status = await core.jobApplications.getCurrentStatus(job.id);
              if (status) map.set(job.id, status);
            } catch {
              // ignore
            }
          }
        }
        setStatusMap(map);
      };
      fetchStatuses();
    }, [jobs, core]);

    const fuseDocs = useMemo(
      () =>
        jobs.map((j) => ({
          job: j,
          position: j.position,
          company_name: j.company_name,
          platform: j.platform,
          location_city: j.location_city,
          work_type: j.work_type,
          work_model: j.work_model,
          tech_stack: j.tech_stack,
          status: statusMap.get(j.id!) || "",
        })),
      [jobs, statusMap],
    );

    const filteredJobs = useMemo(() => {
      if (!searchQuery) return jobs;
      return fuzzySearchAppliedJobs(fuseDocs, searchQuery).map((r) => r.job);
    }, [searchQuery, jobs, fuseDocs]);

    const selectedJob = filteredJobs[selectedIndex] || null;

    const clampIndex = useCallback(
      (idx: number) => Math.max(0, Math.min(filteredJobs.length - 1, idx)),
      [filteredJobs.length],
    );

    useImperativeHandle(ref, () => ({
      getSelectedJob: () => selectedJob,
      openUrl: () => {
        if (!selectedJob) return;
        const { spawn } = require("child_process");
        const cmd =
          process.platform === "darwin"
            ? "open"
            : process.platform === "win32"
              ? "start"
              : "xdg-open";
        spawn(cmd, [selectedJob.url], { detached: true, stdio: "ignore" }).unref();
        onNotification(`Opened ${selectedJob.position}`);
      },
      generateBoth: async () => {
        if (!selectedJob?.id) {
          onNotification("No job selected");
          return null;
        }
        onNotification(`Generating CV & Cover Letter for ${selectedJob.position}...`);
        try {
          const result = await core.cv.generateBoth(selectedJob.id);
          onNotification(`Done! Saved to ${result.cv.outputDir}`);
          return result;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          onNotification(`Generation failed: ${msg}`);
          return null;
        }
      },
      moveDown: () => setSelectedIndex((i) => clampIndex(i + 1)),
      moveUp: () => setSelectedIndex((i) => clampIndex(i - 1)),
      pageDown: (pageSize: number) =>
        setSelectedIndex((i) => clampIndex(i + pageSize)),
      pageUp: (pageSize: number) =>
        setSelectedIndex((i) => clampIndex(i - pageSize)),
      goToTop: () => setSelectedIndex(0),
      goToBottom: () => setSelectedIndex(clampIndex(99999)),
      refresh,
    }));

    if (loading) {
      return (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.primary}>Loading applied jobs...</text>
        </box>
      );
    }

    if (error) {
      return (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.error}>Error: {error}</text>
        </box>
      );
    }

    return (
      <box flexDirection="column" flexGrow={1}>
        <box paddingX={1} height={1}>
          <text fg={COLORS.primary} bold>
            Applied Jobs: {filteredJobs.length}
          </text>
        </box>
        <JobTable
          jobs={filteredJobs}
          selectedIndex={selectedIndex}
          onSelect={setSelectedIndex}
          emptyMessage="No applied jobs found."
          variant="applied"
          getStatus={(job) => statusMap.get(job.id!) || null}
        />
      </box>
    );
  },
);
