import { useState, useLayoutEffect } from "react";
import { useTerminalDimensions } from "@opentui/react";
import type { Job } from "@job-seeker/core";
import { formatJobLine } from "../lib/format.js";
import { COLORS } from "../lib/constants.js";

interface JobTableProps {
  jobs: Job[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  emptyMessage?: string;
}

const COLUMN_HEADER =
  "    Platform │ Company              │ Position                            │ City           │ Work Type  │ Work Model    │ Posted │ Analyzed";

// Keep the selection this many rows away from the screen edge (vim scrolloff)
const SCROLLOFF = 3;

export function JobTable({
  jobs,
  selectedIndex,
  onSelect,
  emptyMessage = "No jobs found.",
}: JobTableProps) {
  const { height } = useTerminalDimensions();
  // Reserve rows: col header(1) + top/bottom padding(2) = 3
  const visibleCount = Math.max(5, height - 3);
  const [scrollOffset, setScrollOffset] = useState(0);

  // Sync scrollOffset so selectedIndex is always visible — useLayoutEffect
  // prevents any visual flicker where the selection is briefly off-screen.
  useLayoutEffect(() => {
    setScrollOffset((currentOffset) => {
      if (selectedIndex < currentOffset + SCROLLOFF) {
        return Math.max(0, selectedIndex - SCROLLOFF);
      }
      if (selectedIndex >= currentOffset + visibleCount - SCROLLOFF) {
        return Math.max(
          0,
          selectedIndex - visibleCount + SCROLLOFF + 1,
        );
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

  // Build simple scrollbar
  const scrollbarChars: string[] = [];
  if (showScrollbar) {
    const ratio = visibleCount / jobs.length;
    const thumbSize = Math.max(1, Math.floor(ratio * visibleCount));
    const maxScrollOffset = jobs.length - visibleCount;
    const scrollRatio = maxScrollOffset > 0 ? scrollOffset / maxScrollOffset : 0;
    const thumbStart = Math.floor(scrollRatio * (visibleCount - thumbSize));

    for (let i = 0; i < visibleCount; i++) {
      if (i >= thumbStart && i < thumbStart + thumbSize) {
        scrollbarChars.push("█");
      } else {
        scrollbarChars.push("░");
      }
    }
  }

  return (
    <box flexDirection="column" flexGrow={1}>
      {/* Column Header */}
      <box height={1} paddingX={1} backgroundColor={COLORS.bgHighlight}>
        <text fg={COLORS.muted}>{COLUMN_HEADER}</text>
      </box>

      {/* List + Scrollbar */}
      <box flexDirection="row" flexGrow={1}>
        <box flexGrow={1} flexDirection="column">
          {visibleJobs.map((job, i) => {
            const actualIndex = scrollOffset + i;
            const isSelected = actualIndex === selectedIndex;
            const line = formatJobLine(job);
            return (
              <box
                key={job.id}
                flexDirection="row"
                height={1}
                backgroundColor={isSelected ? COLORS.primary : undefined}
                onMouseDown={() => onSelect(actualIndex)}
              >
                <text
                  fg={
                    isSelected
                      ? COLORS.bg
                      : job.applied_at
                        ? COLORS.success
                        : COLORS.fg
                  }
                >
                  {line}
                </text>
              </box>
            );
          })}
        </box>

        {showScrollbar && (
          <box
            width={1}
            flexDirection="column"
            backgroundColor={COLORS.bgHighlight}
          >
            {scrollbarChars.map((ch, i) => (
              <text key={i} fg={COLORS.muted}>
                {ch}
              </text>
            ))}
          </box>
        )}
      </box>
    </box>
  );
}
