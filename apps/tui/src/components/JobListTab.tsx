import { useState, useCallback, forwardRef, useImperativeHandle, useEffect, useMemo } from "react";
import { useCore } from "../context/CoreContext.js";
import { useJobList } from "../hooks/useJobList.js";
import { JobTable } from "./JobTable.js";
import { JobPreview } from "./JobPreview.js";
import { COLORS } from "../lib/constants.js";
import { formatStatus } from "../lib/format.js";
import { executeExcludeCompany } from "../lib/excludeCompanyLogic.js";
import type { Job, BothGenerationResult } from "@aussie-job-seeker/core";

export interface JobListTabHandle {
  getSelectedJob: () => Job | null;
  openUrl: () => void;
  excludeCompany: () => Promise<void>;
  generateBoth: () => Promise<BothGenerationResult | null>;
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
  onExcludeCompany?: () => void;
}

export const JobListTab = forwardRef<JobListTabHandle, JobListTabProps>(
  function JobListTab({ showPreview, searchQuery, onNotification, onExcludeCompany }, ref) {
    const core = useCore();
    const { jobs, loading, error, refresh } = useJobList(
      useCallback(() => core.jobs.listPassedFilter(), [core]),
    );
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [appliedIds, setAppliedIds] = useState<Set<number>>(new Set());
    const [selectedStatus, setSelectedStatus] = useState<string | null>(null);

    // Compute filtered jobs BEFORE any hooks reference selectedJob
    const filteredJobs = useMemo(() => {
      if (!searchQuery) return jobs;
      return fuzzySearchJobs(jobs, searchQuery);
    }, [searchQuery, jobs]);

    const selectedJob = filteredJobs[selectedIndex] || null;

    // Fetch applied job IDs for display
    useEffect(() => {
      const fetchApplied = async () => {
        try {
          const appliedJobs = await core.jobApplications.listAppliedJobs();
          setAppliedIds(new Set(appliedJobs.map((j) => j.id!)));
        } catch {
          // silently fail
        }
      };
      fetchApplied();
    }, [jobs, core]);

    // Fetch status for selected job preview
    useEffect(() => {
      const fetchStatus = async () => {
        if (!selectedJob) {
          setSelectedStatus(null);
          return;
        }
        try {
          const status = await core.jobApplications.getCurrentStatus(selectedJob.id!);
          setSelectedStatus(status);
        } catch {
          setSelectedStatus(null);
        }
      };
      fetchStatus();
    }, [selectedJob?.id, core]);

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
        await executeExcludeCompany({
          companyName: selectedJob.company_name,
          addExcluded: (name) => core.excludedCompanies.add(name),
          refresh,
          clampIndex,
          setSelectedIndex,
          onNotification,
          onExcludeCompany,
        });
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
          isApplied={(job) => appliedIds.has(job.id!)}
        />
      </box>
    );

    return (
      <box flexDirection="row" flexGrow={1}>
        {listSide}
        {showPreview && <JobPreview job={selectedJob} status={selectedStatus} />}
      </box>
    );
  },
);
