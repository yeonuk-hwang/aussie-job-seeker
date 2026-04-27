import { useState, useCallback, forwardRef, useImperativeHandle } from "react";
import { useCore } from "../context/CoreContext.js";
import { useJobList } from "../hooks/useJobList.js";
import { JobTable } from "./JobTable.js";
import { COLORS } from "../lib/constants.js";
import { cycleStatus, formatStatus } from "../lib/format.js";
import type { Job } from "@job-seeker/core";

export interface AppliedJobsTabHandle {
  getSelectedJob: () => Job | null;
  openUrl: () => void;
  cycleStatus: (direction: 1 | -1) => Promise<void>;
  moveDown: () => void;
  moveUp: () => void;
  pageDown: (pageSize: number) => void;
  pageUp: (pageSize: number) => void;
  goToTop: () => void;
  goToBottom: () => void;
}

interface AppliedJobsTabProps {
  searchQuery: string;
  onNotification: (msg: string) => void;
}

export const AppliedJobsTab = forwardRef<AppliedJobsTabHandle, AppliedJobsTabProps>(
  function AppliedJobsTab({ searchQuery, onNotification }, ref) {
    const core = useCore();
    const { jobs, loading, error, refresh } = useJobList(
      useCallback(() => core.jobs.listApplied(), [core]),
    );
    const [selectedIndex, setSelectedIndex] = useState(0);

    const filteredJobs = searchQuery
      ? jobs.filter((j) => {
          const q = searchQuery.toLowerCase();
          const fields = [
            j.position,
            j.company_name,
            j.platform,
            j.location_city,
            j.work_type,
            j.work_model,
            j.tech_stack,
            (j as any).application_status,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return fields.includes(q);
        })
      : jobs;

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
      cycleStatus: async (direction: 1 | -1) => {
        if (!selectedJob) return;
        const current = (selectedJob as any).application_status || null;
        const next = cycleStatus(current, direction);
        try {
          await core.jobs.updateStatus(selectedJob.id, next);
          onNotification(
            `Status: ${formatStatus(current)} → ${formatStatus(next)}`,
          );
          await refresh();
        } catch (err) {
          onNotification(`Failed: ${err}`);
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
        />
      </box>
    );
  },
);
