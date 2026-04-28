import { useState, useLayoutEffect } from "react";
import { useTerminalDimensions } from "@opentui/react";
import type { Job } from "@aussie-job-seeker/core";
import { formatJobLine, formatJobHeader, formatAppliedJobLine, formatAppliedJobHeader } from "../lib/format.js";
import { COLORS } from "../lib/constants.js";

interface JobTableProps {
  jobs: Job[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  emptyMessage?: string;
  variant?: "default" | "applied";
  isApplied?: (job: Job) => boolean;
  getStatus?: (job: Job) => string | null;
}

export function JobTable({
  jobs,
  selectedIndex,
  onSelect,
  emptyMessage = "No jobs found.",
  variant = "default",
  isApplied,
  getStatus,
}: JobTableProps) {
  const { height } = useTerminalDimensions();
  const visibleCount = Math.max(5, height - 3);
  const [scrollOffset, setScrollOffset] = useState(0);

  useLayoutEffect(() => {
    setScrollOffset((currentOffset) => {
      if (selectedIndex < currentOffset) {
        return selectedIndex;
      }
      if (selectedIndex >= currentOffset + visibleCount) {
        return Math.max(0, selectedIndex - visibleCount + 1);
      }
      return currentOffset;
    });
  }, [selectedIndex, visibleCount]);

  if (jobs.length === 0) {
    return (
      <box flexGrow={1} justifyContent="center" alignItems="center">
        <text fg={COLORS.warning}>{emptyMessage}</text>
      </box>
    );
  }

  const visibleJobs = jobs.slice(scrollOffset, scrollOffset + visibleCount);
  const showScrollbar = jobs.length > visibleCount;

  const scrollbarChars: string[] = [];
  if (showScrollbar) {
    const ratio = visibleCount / jobs.length;
    const thumbSize = Math.max(1, Math.floor(ratio * visibleCount));
    const maxScrollOffset = jobs.length - visibleCount;
    const scrollRatio = maxScrollOffset > 0 ? scrollOffset / maxScrollOffset : 0;
    const thumbStart = Math.floor(scrollRatio * (visibleCount - thumbSize));
    for (let i = 0; i < visibleCount; i++) {
      scrollbarChars.push(i >= thumbStart && i < thumbStart + thumbSize ? "█" : "░");
    }
  }

  const headerText = variant === "applied" ? formatAppliedJobHeader() : formatJobHeader();
  const formatLine = (job: Job) => {
    if (variant === "applied") {
      return formatAppliedJobLine(job, getStatus ? getStatus(job) : null);
    }
    return formatJobLine(job, isApplied ? isApplied(job) : false);
  };

  return (
    <box flexDirection="column" flexGrow={1}>
      <box height={1} paddingX={1}>
        <text fg={COLORS.muted}>{headerText}</text>
      </box>

      <box flexDirection="row" flexGrow={1}>
        <box flexGrow={1} flexDirection="column">
          {visibleJobs.map((job, i) => {
            const actualIndex = scrollOffset + i;
            const isSelected = actualIndex === selectedIndex;
            const line = formatLine(job);
            return (
                <box
                key={job.id}
                flexDirection="row"
                height={1}
                onMouseDown={() => onSelect(actualIndex)}
              >
                <text
                  fg={
                    isSelected
                      ? COLORS.primary
                      : isApplied && isApplied(job)
                        ? COLORS.success
                        : COLORS.fg
                  }
                  bold={isSelected}
                >
                  {line}
                </text>
              </box>
            );
          })}
        </box>

        {showScrollbar && (
          <box width={1} flexDirection="column">
            {scrollbarChars.map((ch, i) => (
              <text key={i} fg={COLORS.muted}>{ch}</text>
            ))}
          </box>
        )}
      </box>
    </box>
  );
}
