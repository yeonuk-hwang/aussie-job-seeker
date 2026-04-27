import { useState, useCallback, forwardRef, useImperativeHandle } from "react";
import { useCore } from "../context/CoreContext.js";
import { useJobList } from "../hooks/useJobList.js";
import { JobTable } from "./JobTable.js";
import { JobPreview } from "./JobPreview.js";
import { COLORS } from "../lib/constants.js";
import { cycleStatus, formatStatus } from "../lib/format.js";
import type { Job } from "@job-seeker/core";

export interface JobListTabHandle {
  getSelectedJob: () => Job | null;
  openUrl: () => void;
  excludeCompany: () => Promise<void>;
  cycleStatus: (direction: 1 | -1) => Promise<void>;
  moveDown: () => void;
  moveUp: () => void;
  pageDown: (pageSize: number) => void;
  pageUp: (pageSize: number) => void;
  goToTop: () => void;
  goToBottom: () => void;
  refresh: () => Promise<void>;
}

interface JobListTabProps {
  showPreview: boolean;
  searchQuery: string;
  onNotification: (msg: string) => void;
}

export const JobListTab = forwardRef<JobListTabHandle, JobListTabProps>(
  function JobListTab({ showPreview, searchQuery, onNotification }, ref) {
    const core = useCore();
    const { jobs, loading, error, refresh } = useJobList(
      useCallback(() => core.jobs.listPassedFilter(), [core]),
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
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return fields.includes(q);
        })
      : jobs;

    const selectedJob = filteredJobs[selectedIndex] || null;

    const clampIndex = useCallback(
      (idx: number) =>
        Math.max(0, Math.min(filteredJobs.length - 1, idx)),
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
      excludeCompany: async () => {
        if (!selectedJob?.company_name) return;
        try {
          await core.excludedCompanies.add(selectedJob.company_name);
          onNotification(`Excluded ${selectedJob.company_name}`);
          await refresh();
          setSelectedIndex((i) => clampIndex(i));
        } catch (err) {
          onNotification(`Failed: ${err}`);
        }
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
      refresh,
    }));

    if (loading) {
      return (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.primary}>Loading jobs...</text>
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

    const listSide = (
      <box width={showPreview ? "50%" : "100%"} flexDirection="column">
        <box paddingX={1} height={1}>
          <text fg={COLORS.primary} bold>
            Jobs: {filteredJobs.length}
          </text>
        </box>
        <JobTable
          jobs={filteredJobs}
          selectedIndex={selectedIndex}
          onSelect={setSelectedIndex}
        />
      </box>
    );

    return (
      <box flexDirection="row" flexGrow={1}>
        {listSide}
        {showPreview && <JobPreview job={selectedJob} />}
      </box>
    );
  },
);
