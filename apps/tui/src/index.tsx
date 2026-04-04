import React, { useState, useEffect, useCallback, useMemo } from "react";
import { createRoot, useAppContext, useKeyboard } from "@opentui/react";
import { createCliRenderer, Box, Text } from "@opentui/core";
import { createCore, type Job } from "@job-seeker/core";
import { loadConfig } from "@job-seeker/config";
import { spawn } from "child_process";
import { writeFileSync, mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  formatJobLine,
  formatJobToMarkdown,
  calculateVisibleRange,
  type ViewMode,
} from "./lib/job-utils";

// Color scheme (Tokyo Night inspired)
const colors = {
  bgDark: "#1a1a1a",
  bgMedium: "#252525",
  bgLight: "#333333",
  selectedBg: "#283457",
  border: "#565f89",
  text: "#a9b1d6",
  textBright: "#c0caf5",
  textMuted: "#565f89",
  accent: "#7aa2f7",
  error: "#f7768e",
};

// Fixed UI dimensions
const UI = {
  headerHeight: 1,
  columnHeaderHeight: 1,
  statusBarHeight: 1,
  previewWidthPercent: 40,
};

interface AppState {
  jobs: Job[];
  filteredJobs: Job[];
  selectedIndex: number;
  scrollOffset: number;
  viewMode: ViewMode;
  showHelp: boolean;
  loading: boolean;
  error: string | null;
  terminalWidth: number;
  terminalHeight: number;
}

function App() {
  const { renderer } = useAppContext();

  const [state, setState] = useState<AppState>({
    jobs: [],
    filteredJobs: [],
    selectedIndex: 0,
    scrollOffset: 0,
    viewMode: "list",
    showHelp: false,
    loading: true,
    error: null,
    terminalWidth: renderer?.terminalWidth || 100,
    terminalHeight: renderer?.terminalHeight || 24,
  });

  // Load jobs on mount
  useEffect(() => {
    async function loadJobs() {
      try {
        const config = loadConfig();
        const core = createCore({ databasePath: config.database.path });
        const allJobs = await core.listJobs();
        // Filter out jobs that are marked as filtered (is_filtered === true)
        const visibleJobs = allJobs.filter((job) => !job.is_filtered);
        setState((prev) => ({
          ...prev,
          jobs: allJobs,
          filteredJobs: visibleJobs,
          loading: false,
        }));
      } catch (err) {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Failed to load jobs",
          loading: false,
        }));
      }
    }
    loadJobs();
  }, []);

  // Update terminal dimensions on resize
  useEffect(() => {
    if (!renderer) return;

    const handleResize = () => {
      setState((prev) => ({
        ...prev,
        terminalWidth: renderer.terminalWidth,
        terminalHeight: renderer.terminalHeight,
      }));
    };

    renderer.on("resize", handleResize);
    return () => {
      renderer.off("resize", handleResize);
    };
  }, [renderer]);

  // Calculate dimensions
  const listWidthPercent =
    state.viewMode === "preview" ? 100 - UI.previewWidthPercent : 100;

  const previewWidthPercent = UI.previewWidthPercent;

  // Calculate visible rows
  const fixedHeight =
    UI.headerHeight + UI.columnHeaderHeight + UI.statusBarHeight;
  const visibleRowCount = Math.max(3, state.terminalHeight - fixedHeight - 4);

  // Calculate scroll range
  const visibleRange = useMemo(() => {
    return calculateVisibleRange(
      state.selectedIndex,
      visibleRowCount,
      state.filteredJobs.length,
      state.scrollOffset,
    );
  }, [
    state.selectedIndex,
    visibleRowCount,
    state.filteredJobs.length,
    state.scrollOffset,
  ]);

  // Update scroll offset when range changes
  useEffect(() => {
    setState((prev) => ({ ...prev, scrollOffset: visibleRange.start }));
  }, [visibleRange.start]);

  // Get visible jobs
  const visibleJobs = useMemo(() => {
    return state.filteredJobs.slice(visibleRange.start, visibleRange.end);
  }, [state.filteredJobs, visibleRange]);

  // Get selected job
  const selectedJob = state.filteredJobs[state.selectedIndex] || null;

  // Navigation handlers
  const moveDown = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedIndex: Math.min(
        prev.filteredJobs.length - 1,
        prev.selectedIndex + 1,
      ),
    }));
  }, []);

  const moveUp = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedIndex: Math.max(0, prev.selectedIndex - 1),
    }));
  }, []);

  const pageDown = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedIndex: Math.min(
        prev.filteredJobs.length - 1,
        prev.selectedIndex + visibleRowCount,
      ),
    }));
  }, [visibleRowCount]);

  const pageUp = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedIndex: Math.max(0, prev.selectedIndex - visibleRowCount),
    }));
  }, [visibleRowCount]);

  const goToTop = useCallback(() => {
    setState((prev) => ({ ...prev, selectedIndex: 0 }));
  }, []);

  const goToBottom = useCallback(() => {
    setState((prev) => ({
      ...prev,
      selectedIndex: Math.max(0, prev.filteredJobs.length - 1),
    }));
  }, []);

  const togglePreview = useCallback(() => {
    setState((prev) => ({
      ...prev,
      viewMode: prev.viewMode === "list" ? "preview" : "list",
    }));
  }, []);

  const toggleHelp = useCallback(() => {
    setState((prev) => ({
      ...prev,
      showHelp: !prev.showHelp,
    }));
  }, []);

  // Search using external fzf
  const openFzfSearch = useCallback(async () => {
    if (!renderer || state.filteredJobs.length === 0) return;

    // Build input for fzf: "ID | formatted line"
    const lines = state.filteredJobs.map((job) => {
      const formatted = formatJobLine(job);
      return `${job.id}\t${formatted}`;
    });

    const input = lines.join("\n");

    // Suspend renderer
    renderer.suspend();

    try {
      // Use fzf with custom delimiter to extract ID
      const fzf = spawn(
        "fzf",
        [
          "--delimiter=\t",
          "--with-nth=2..", // Show only formatted line (hide ID)
          "--header=Search jobs (type to filter, Enter to select, Esc to cancel)",
          "--prompt=> ",
        ],
        {
          stdio: ["pipe", "pipe", "inherit"],
        },
      );

      // Write jobs to fzf stdin
      fzf.stdin.write(input);
      fzf.stdin.end();

      let output = "";
      fzf.stdout.on("data", (data) => {
        output += data.toString();
      });

      await new Promise<void>((resolve) => {
        fzf.on("close", (code) => {
          resolve();
        });
      });

      // Parse result
      const selectedLine = output.trim();
      if (selectedLine) {
        const selectedId = parseInt(selectedLine.split("\t")[0]!, 10);
        const selectedIndex = state.filteredJobs.findIndex(
          (j) => j.id === selectedId,
        );

        if (selectedIndex !== -1) {
          setState((prev) => ({
            ...prev,
            selectedIndex,
            scrollOffset:
              Math.floor(selectedIndex / visibleRowCount) * visibleRowCount,
          }));
        }
      }
    } catch (err) {
      // fzf error - silently ignore (user cancelled or fzf not available)
    } finally {
      renderer.resume();
    }
  }, [renderer, state.filteredJobs, visibleRowCount]);

  // Action handlers
  const openInNvim = useCallback(async () => {
    if (!selectedJob || !renderer) return;

    const markdown = formatJobToMarkdown(selectedJob);
    const tempDir = mkdtempSync(join(tmpdir(), "job-viewer-"));
    const tempFile = join(tempDir, `job-${selectedJob.id}.md`);

    writeFileSync(tempFile, markdown, "utf-8");

    // Suspend renderer
    renderer.suspend();

    // Spawn nvim
    const nvim = spawn("nvim", [tempFile], {
      stdio: "inherit",
      detached: false,
    });

    nvim.on("exit", () => {
      // Cleanup temp file
      try {
        rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
      // Resume renderer
      renderer.resume();
    });
  }, [selectedJob, renderer]);

  const openUrl = useCallback(() => {
    if (!selectedJob) return;

    const command =
      process.platform === "darwin"
        ? "open"
        : process.platform === "win32"
          ? "start"
          : "xdg-open";

    spawn(command, [selectedJob.url], {
      detached: true,
      stdio: "ignore",
    }).unref();
  }, [selectedJob]);

  // Keyboard handling
  useKeyboard((key) => {
    // Always allow quit regardless of state
    if (key.name === "q" || key.name === "escape") {
      // Close help modal if open
      if (state.showHelp) {
        toggleHelp();
        return;
      }
      if (renderer) {
        renderer.destroy();
      }
      process.exit(0);
    }

    // Close help modal with 'h' key
    if (key.name === "h" && state.showHelp) {
      toggleHelp();
      return;
    }

    // Block other actions when help is open
    if (state.showHelp) return;

    // Block other actions during loading or when no jobs
    if (state.loading || state.filteredJobs.length === 0) return;

    // Normal mode keybindings
    switch (key.name) {
      case "down":
      case "j":
        moveDown();
        break;
      case "up":
      case "k":
        moveUp();
        break;
      case "d":
        if (key.ctrl) {
          pageDown();
        }
        break;
      case "u":
        if (key.ctrl) {
          pageUp();
        }
        break;
      case "g":
        if (key.shift) {
          goToBottom();
        } else {
          goToTop();
        }
        break;
      case "p":
        togglePreview();
        break;
      case "/":
        openFzfSearch();
        break;
      case "return":
      case "enter":
        openInNvim();
        break;
      case "o":
        openUrl();
        break;
      case "h":
        toggleHelp();
        break;
    }
  });

  // Render helpers
  const renderHeader = () => (
    <box
      style={{
        height: UI.headerHeight,
        flexDirection: "row",
        backgroundColor: colors.bgDark,
        paddingLeft: 1,
        paddingRight: 1,
      }}
    >
      <text
        content={`Jobs: ${state.filteredJobs.length}/${state.jobs.length}`}
      />
      <text
        content={` │ ${state.viewMode === "preview" ? "[Preview]" : "[List]"}`}
      />
    </box>
  );

  const renderColumnHeaders = () => (
    <box
      style={{
        height: UI.columnHeaderHeight,
        flexDirection: "row",
        backgroundColor: colors.bgLight,
        paddingLeft: 1,
        paddingRight: 1,
      }}
    >
      <text content="Platform │ Company              │ Position                          │ City           │ Work Type  │ Work Model     │ Date" />
    </box>
  );

  const renderJobRow = (job: Job, index: number) => {
    const actualIndex = state.scrollOffset + index;
    const isSelected = actualIndex === state.selectedIndex;

    return (
      <box
        key={job.id}
        style={{
          height: 1,
          flexDirection: "row",
          backgroundColor: isSelected ? colors.selectedBg : undefined,
          paddingLeft: 1,
          paddingRight: 1,
        }}
        onMouseDown={() => {
          setState((prev) => ({ ...prev, selectedIndex: actualIndex }));
        }}
      >
        <text content={formatJobLine(job)} />
      </box>
    );
  };

  const renderPreviewPane = () => {
    if (state.viewMode !== "preview" || !selectedJob) return null;

    const lines: string[] = [];

    // Title
    lines.push(`Position: ${selectedJob.position || "N/A"}`);
    lines.push("");

    // Basic Info
    lines.push(`Company: ${selectedJob.company_name || "N/A"}`);
    lines.push(`Platform: ${selectedJob.platform || "N/A"}`);
    const location = selectedJob.location_city
      ? `${selectedJob.location_city}${selectedJob.location_suburb ? ` (${selectedJob.location_suburb})` : ""}`
      : "N/A";
    lines.push(`Location: ${location}`);
    lines.push(`Work Type: ${selectedJob.work_type || "N/A"}`);
    lines.push(`Work Model: ${selectedJob.work_model || "N/A"}`);
    lines.push(`Posted: ${selectedJob.posted_at || "N/A"}`);
    lines.push("");

    // Company Summary
    if (selectedJob.company_summary) {
      lines.push("Company Summary:");
      lines.push(selectedJob.company_summary);
      lines.push("");
    }

    // Position Summary
    if (selectedJob.position_summary) {
      lines.push("Position Summary:");
      lines.push(selectedJob.position_summary);
      lines.push("");
    }

    // Requirements
    if (selectedJob.requirements_summary) {
      lines.push("Requirements:");
      lines.push(selectedJob.requirements_summary);
      lines.push("");
    }

    // Tech Stack
    if (selectedJob.tech_stack) {
      lines.push("Tech Stack:");
      try {
        const techs = JSON.parse(selectedJob.tech_stack);
        lines.push(
          Array.isArray(techs) ? techs.join(", ") : selectedJob.tech_stack,
        );
      } catch {
        lines.push(selectedJob.tech_stack);
      }
      lines.push("");
    }

    // URL
    lines.push(`URL: ${selectedJob.url || "N/A"}`);

    return (
      <box
        style={{
          width: `${previewWidthPercent}%`,
          flexDirection: "column",
          backgroundColor: colors.bgMedium,
          padding: 1,
        }}
      >
        {lines.map((line, i) => (
          <box key={i} style={{ height: 1, flexDirection: "row" }}>
            <text content={line} />
          </box>
        ))}
      </box>
    );
  };

  const renderStatusBar = () => (
    <box
      style={{
        height: UI.statusBarHeight,
        flexDirection: "row",
        backgroundColor: colors.bgDark,
        paddingLeft: 1,
        paddingRight: 1,
      }}
    >
      <text
        content={`${state.selectedIndex + 1}/${state.filteredJobs.length}`}
      />
      <text
        content={
          " │ j/k:nav /:search p:preview o:url <Enter>:nvim h:help q:quit"
        }
      />
    </box>
  );

  const renderHelpModal = () => {
    if (!state.showHelp) return null;

    const helpLines = [
      "╔════════════════════════════════════════════════════════════════╗",
      "║                     KEYBOARD SHORTCUTS                         ║",
      "╠════════════════════════════════════════════════════════════════╣",
      "║  NAVIGATION                                                    ║",
      "║    j / ↓     Move down                                         ║",
      "║    k / ↑     Move up                                           ║",
      "║    Ctrl+d    Page down                                         ║",
      "║    Ctrl+u    Page up                                           ║",
      "║    g         Go to top                                         ║",
      "║    G         Go to bottom                                      ║",
      "║                                                                ║",
      "║  VIEW                                                          ║",
      "║    p         Toggle preview pane                               ║",
      "║    h         Toggle this help                                  ║",
      "║                                                                ║",
      "║  SEARCH (uses external fzf)                                    ║",
      "║    /         Open fzf search interface                         ║",
      "║              Type to fuzzy filter, Enter to select             ║",
      "║              Esc to cancel                                     ║",
      "║                                                                ║",
      "║  ACTIONS                                                       ║",
      "║    Enter     Open in Neovim                                    ║",
      "║    o         Open URL in browser                               ║",
      "║    q         Quit                                              ║",
      "╚════════════════════════════════════════════════════════════════╝",
    ];

    return (
      <box
        style={{
          position: "absolute",
          top: 2,
          left: "10%",
          right: "10%",
          bottom: 2,
          backgroundColor: colors.bgMedium,
          borderStyle: "single",
          borderColor: colors.accent,
          flexDirection: "column",
          padding: 1,
        }}
      >
        {helpLines.map((line, i) => (
          <box key={i} style={{ height: 1, flexDirection: "row" }}>
            <text content={line} />
          </box>
        ))}
      </box>
    );
  };

  // Main render
  if (state.loading) {
    return (
      <box
        style={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bgDark,
        }}
      >
        <text content="Loading jobs..." />
      </box>
    );
  }

  if (state.error) {
    return (
      <box
        style={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bgDark,
        }}
      >
        <text content={`Error: ${state.error}`} />
      </box>
    );
  }

  if (state.jobs.length === 0) {
    return (
      <box
        style={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.bgDark,
        }}
      >
        <text content="No jobs found in database" />
      </box>
    );
  }

  return (
    <box
      style={{
        flexGrow: 1,
        flexDirection: "column",
        backgroundColor: colors.bgDark,
      }}
    >
      {renderHeader()}
      {renderColumnHeaders()}

      <box style={{ flexGrow: 1, flexDirection: "row" }}>
        {/* Job List */}
        <box
          style={{
            width: `${listWidthPercent}%`,
            flexDirection: "column",
          }}
        >
          {visibleJobs.map((job, index) => renderJobRow(job, index))}
        </box>

        {/* Preview Pane */}
        {renderPreviewPane()}
      </box>

      {renderStatusBar()}
      {renderHelpModal()}
    </box>
  );
}

// Entry point
async function main() {
  const renderer = await createCliRenderer({
    exitOnCtrlC: false,
    useMouse: true,
    autoFocus: true,
    screenMode: "alternate-screen",
  });

  const root = createRoot(renderer);
  root.render(<App />);

  renderer.start();
}

main().catch((err) => {
  console.error("Failed to start TUI:", err);
  process.exit(1);
});
