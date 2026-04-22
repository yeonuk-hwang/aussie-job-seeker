import React, { useCallback } from "react";
import { render, Box, Text, useInput, useApp, Newline } from "ink";
import { createCore } from "@job-seeker/core";
import { loadConfig } from "@job-seeker/config";
import { formatJobLine, formatPreview } from "./lib/format.js";
import { useAppState } from "./hooks/useAppState.js";
import { useKeyHandler } from "./hooks/useKeyHandler.js";

function HelpModal() {
  const lines = [
    "╔══════════════════════════════════════════════════════╗",
    "║              KEYBOARD SHORTCUTS                      ║",
    "╠══════════════════════════════════════════════════════╣",
    "║  NAVIGATION                                         ║",
    "║    j/↓     Move down                                ║",
    "║    k/↑     Move up                                  ║",
    "║    Ctrl+d  Page down                                ║",
    "║    Ctrl+u  Page up (in normal mode)                 ║",
    "║    g       Go to top                                ║",
    "║    G       Go to bottom                             ║",
    "║                                                      ║",
    "║  SEARCH                                             ║",
    "║    /       Enter search mode                         ║",
    "║              Type to filter, then Enter to commit  ║",
    "║              Esc to cancel and restore               ║",
    "║              Backspace to delete, Ctrl+u to clear    ║",
    "║                                                      ║",
    "║  VIEW                                               ║",
    "║    p       Toggle preview pane                       ║",
    "║    h       Toggle this help                          ║",
    "║                                                      ║",
    "║  ACTIONS                                             ║",
    "║    Enter/o Open URL in browser                      ║",
    "║    a       Mark as applied                          ║",
    "║    u       Unmark applied                           ║",
    "║    y       Copy job description to clipboard        ║",
    "║    q/Esc   Quit                                     ║",
    "╚══════════════════════════════════════════════════════╝",
  ];
  return React.createElement(
    Box,
    { flexDirection: "column", borderStyle: "round", borderColor: "cyan", paddingX: 1 },
    ...lines.map((line, i) => React.createElement(Text, { key: i }, line)),
  );
}

function App() {
  const {
    state, core, VISIBLE_ROWS, notify,
    enterSearchMode, commitSearch, cancelSearch, updateDraft,
    moveDown, moveUp, pageDown, pageUp, goToTop, goToBottom,
    togglePreview, toggleHelp,
    markAsApplied, unmarkApplied, copyDescription, openUrl, selectIndex,
  } = useAppState();

  const { exit } = useApp();

  const handlers = {
    enterSearch: enterSearchMode,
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
    quit: useCallback(() => { if (core) core.close(); exit(); }, [core, exit]),
    selectIndex,
  };

  const keyHandler = useKeyHandler(state, handlers);

  useInput((input, key) => {
    keyHandler(input, key);
  });

  if (state.loading) {
    return React.createElement(Box, { justifyContent: "center", alignItems: "center" }, React.createElement(Text, { color: "cyan" }, "Loading jobs..."));
  }

  if (state.error) {
    return React.createElement(Box, null, React.createElement(Text, { color: "red" }, `Error: ${state.error}`));
  }

  const selectedJob = state.filteredJobs[state.selectedIndex] || null;
  const visible = state.filteredJobs.length > 0
    ? state.filteredJobs.slice(state.scrollOffset, state.scrollOffset + VISIBLE_ROWS)
    : [];

  // Header
  const headerLine = React.createElement(
    Box,
    { paddingX: 1 },
    React.createElement(Text, { bold: true, color: "cyan" }, `Jobs: ${state.filteredJobs.length}/${state.allJobs.length} `),
    React.createElement(Text, { color: state.committedQuery ? "yellow" : "gray" },
      state.committedQuery ? `Filter: "${state.committedQuery}"` : state.viewMode === "preview" ? "[Preview]" : "[List]"),
  );

  const colHeader = React.createElement(
    Box,
    { paddingX: 1 },
    React.createElement(Text, { bold: true }, "    Platform │ Company              │ Position                            │ City           │ Work Type  │ Work Model    │ Posted │ Analyzed"),
  );

  // Job rows
  const jobRows = visible.map((job, i) => {
    const idx = state.scrollOffset + i;
    const sel = idx === state.selectedIndex;
    const markerChar = job.applied_at ? "✓" : " ";
    const line = formatJobLine(job);
    if (sel) {
      return React.createElement(
        Box,
        { key: job.id, paddingX: 1 },
        React.createElement(Text, { bold: true, inverse: true }, ` ${markerChar} ${line} `),
      );
    }
    return React.createElement(
      Box,
      { key: job.id, paddingX: 1 },
      React.createElement(Text, { color: job.applied_at ? "green" : "gray" }, `${markerChar} `),
      React.createElement(Text, { color: "gray" }, line),
    );
  });

  const listPane = state.filteredJobs.length === 0
    ? React.createElement(Box, { justifyContent: "center", alignItems: "center", height: VISIBLE_ROWS },
        React.createElement(Text, { color: "yellow" }, state.isSearchMode
          ? "No matches. Esc to cancel."
          : "No jobs found. Press / to search."))
    : React.createElement(Box, { flexDirection: "column", height: VISIBLE_ROWS }, ...jobRows);

  const previewPane = state.viewMode === "preview" && selectedJob
    ? React.createElement(
        Box,
        { flexDirection: "column", width: "50%", borderStyle: "single", borderColor: "cyan" },
        ...formatPreview(selectedJob).split("\n").slice(0, VISIBLE_ROWS).map((line, i) =>
          React.createElement(Text, { key: i }, line),
        ),
      )
    : null;

  const mainContent = previewPane
    ? React.createElement(Box, { flexDirection: "row" }, listPane, previewPane)
    : listPane;

  const searchBar = state.isSearchMode
    ? React.createElement(
        Box,
        { paddingX: 1 },
        React.createElement(Text, { color: "black", backgroundColor: "yellow" },
          `/${state.draftQuery}  (${state.filteredJobs.length} matches) Enter:commit Esc:cancel Ctrl+u:clear`),
      )
    : null;

  const notifLine = state.notification
    ? React.createElement(Box, { paddingX: 1 }, React.createElement(Text, { color: "yellow" }, state.notification))
    : null;

  const statusBar = React.createElement(
    Box,
    { paddingX: 1 },
    React.createElement(Text, { color: "gray" }, `${state.selectedIndex + 1}/${state.filteredJobs.length} `),
    React.createElement(Text, { color: "cyan" }, "j/k:nav /:search p:preview a:apply u:unapply y:copy o:url h:help q:quit"),
  );

  if (state.showHelp) {
    return React.createElement(
      Box,
      { flexDirection: "column" },
      headerLine,
      React.createElement(Newline, null),
      HelpModal(),
    );
  }

  return React.createElement(
    Box,
    { flexDirection: "column" },
    headerLine,
    colHeader,
    mainContent,
    searchBar,
    notifLine,
    statusBar,
  );
}

async function main() {
  const { waitUntilExit } = render(React.createElement(App));
  await waitUntilExit();
}

main().catch((err) => {
  console.error("Failed to start TUI:", err);
  process.exit(1);
});