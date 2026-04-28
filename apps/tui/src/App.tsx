import { useState, useCallback, useEffect, useRef } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { RGBA, VignetteEffect } from "@opentui/core";
import { createCore, type JobSeekerCore } from "@aussie-job-seeker/core";
import { loadConfig } from "@aussie-job-seeker/config";
import { CoreContext } from "./context/CoreContext.js";
import { Header } from "./components/Header.js";
import { StatusBar } from "./components/StatusBar.js";
import { JobListTab, type JobListTabHandle } from "./components/JobListTab.js";
import { SearchUrlTab, type SearchUrlTabHandle } from "./components/SearchUrlTab.js";
import { AppliedJobsTab, type AppliedJobsTabHandle } from "./components/AppliedJobsTab.js";
import { HelpModal } from "./components/HelpModal.js";
import { ExcludedCompaniesModal } from "./components/ExcludedCompaniesModal.js";
import { StatusModal } from "./components/StatusModal.js";
import { AddSearchUrlModal } from "./components/AddSearchUrlModal.js";
import { EditSearchUrlModal } from "./components/EditSearchUrlModal.js";
import { useExcludedCompanies } from "./hooks/useExcludedCompanies.js";
import { TABS, type TabId, COLORS } from "./lib/constants.js";

export function App() {
  const renderer = useRenderer();
  useEffect(() => {
    const fx = new VignetteEffect(0);
    const post = fx.apply.bind(fx);
    renderer.addPostProcessFn(post);
  }, [renderer]);
  const { height } = useTerminalDimensions();
  // Approximate visible rows: terminal height - header(1) - status(1) - column header(1) - count(1) - margins(2)
  const pageSize = Math.max(1, height - 6);

  const [core, setCore] = useState<JobSeekerCore | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("jobs");
  const [showPreview, setShowPreview] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showExcluded, setShowExcluded] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusModalJobId, setStatusModalJobId] = useState<number | null>(null);
  const [statusModalCurrent, setStatusModalCurrent] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editUrlId, setEditUrlId] = useState<number | null>(null);
  const [editUrlData, setEditUrlData] = useState<{ url: string; title: string } | null>(null);
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notification, setNotification] = useState<string | null>(null);
  const [pendingG, setPendingG] = useState(false);
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingGTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const jobListRef = useRef<JobListTabHandle>(null);
  const searchUrlRef = useRef<SearchUrlTabHandle>(null);
  const appliedRef = useRef<AppliedJobsTabHandle>(null);

  // Initialize core
  useEffect(() => {
    const config = loadConfig();
    const c = createCore({ databasePath: config.database.path });
    setCore(c);
    return () => {
      c.close();
    };
  }, []);

  const notify = useCallback((msg: string) => {
    setNotification(msg);
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    notifTimerRef.current = setTimeout(() => setNotification(null), 3000);
  }, []);

  const { companies: excludedCompanies, refresh: refreshExcluded } =
    useExcludedCompanies(
      useCallback(async () => {
        if (!core) return [];
        return core.excludedCompanies.list();
      }, [core]),
    );

  const moveTab = useCallback(
    (delta: number) => {
      const idx = TABS.findIndex((t) => t.id === activeTab);
      const next = (idx + delta + TABS.length) % TABS.length;
      setActiveTab(TABS[next].id);
    },
    [activeTab],
  );

  const jumpTab = useCallback((num: number) => {
    if (num >= 1 && num <= TABS.length) {
      setActiveTab(TABS[num - 1].id);
    }
  }, []);

  const getActiveHandle = useCallback(() => {
    switch (activeTab) {
      case "jobs":
        return jobListRef.current;
      case "urls":
        return searchUrlRef.current;
      case "applied":
        return appliedRef.current;
    }
  }, [activeTab]);

  const handleMoveDown = useCallback(() => {
    getActiveHandle()?.moveDown();
  }, [getActiveHandle]);

  const handleMoveUp = useCallback(() => {
    getActiveHandle()?.moveUp();
  }, [getActiveHandle]);

  const handleGoToTop = useCallback(() => {
    getActiveHandle()?.goToTop();
  }, [getActiveHandle]);

  const handleGoToBottom = useCallback(() => {
    getActiveHandle()?.goToBottom();
  }, [getActiveHandle]);

  const handlePageDown = useCallback(() => {
    getActiveHandle()?.pageDown?.(pageSize);
  }, [getActiveHandle, pageSize]);

  const handlePageUp = useCallback(() => {
    getActiveHandle()?.pageUp?.(pageSize);
  }, [getActiveHandle, pageSize]);

  const handleOpenUrl = useCallback(() => {
    if (activeTab === "jobs") {
      jobListRef.current?.openUrl();
    } else if (activeTab === "applied") {
      appliedRef.current?.openUrl();
    }
  }, [activeTab]);

  const handleExcludeCompany = useCallback(() => {
    if (activeTab === "jobs") {
      jobListRef.current?.excludeCompany();
    }
  }, [activeTab]);

  const handleApplyOrChangeStatus = useCallback(async () => {
    const job =
      activeTab === "jobs"
        ? jobListRef.current?.getSelectedJob()
        : appliedRef.current?.getSelectedJob();
    if (!job || !core) return;

    const isApplied = await core.jobApplications.isApplied(job.id!);
    if (!isApplied) {
      // First time: instantly apply with default status
      try {
        await core.jobApplications.transitionStatus(job.id!, "APPLIED");
        notify(`Applied: ${job.position}`);
        await jobListRef.current?.refresh();
        await appliedRef.current?.refresh?.();
      } catch (err) {
        notify(`Failed: ${err}`);
      }
    } else {
      // Already applied: open status modal
      const status = await core.jobApplications.getCurrentStatus(job.id!);
      setStatusModalJobId(job.id!);
      setStatusModalCurrent(status);
      setShowStatusModal(true);
    }
  }, [activeTab, core, notify]);

  const handleToggleUrl = useCallback(() => {
    if (activeTab === "urls") {
      searchUrlRef.current?.toggle();
    }
  }, [activeTab]);

  const handleDeleteUrl = useCallback(() => {
    if (activeTab === "urls") {
      searchUrlRef.current?.deleteUrl();
    }
  }, [activeTab]);

  const handleShowAddUrl = useCallback(() => {
    if (activeTab === "urls") {
      setShowAddModal(true);
    }
  }, [activeTab]);

  const handleShowEditUrl = useCallback(() => {
    if (activeTab === "urls") {
      const url = searchUrlRef.current;
      const selected = url?.getSelectedUrl?.();
      if (selected) {
        setEditUrlId(selected.id);
        setEditUrlData({ url: selected.url, title: selected.title || "" });
        setShowEditModal(true);
      }
    }
  }, [activeTab]);

  // Keyboard handling
  useKeyboard((key) => {
    // Modal / Search escape
    if (key.name === "escape" || (key.ctrl && key.name === "c")) {
      if (showHelp) {
        setShowHelp(false);
        return;
      }
      if (showExcluded) {
        setShowExcluded(false);
        return;
      }
      if (showStatusModal) {
        setShowStatusModal(false);
        return;
      }
      if (showAddModal) {
        setShowAddModal(false);
        return;
      }
      if (showEditModal) {
        setShowEditModal(false);
        return;
      }
      if (isSearchMode) {
        setIsSearchMode(false);
        setSearchQuery("");
        return;
      }
      renderer.destroy();
      return;
    }

    if (key.name === "q" && !isSearchMode && !showHelp && !showExcluded && !showAddModal && !showEditModal) {
      renderer.destroy();
      return;
    }

    // Help toggle
    if (key.name === "?" || (key.shift && key.name === "/")) {
      if (!isSearchMode && !showAddModal && !showEditModal) {
        setShowHelp((h) => !h);
      }
      return;
    }

    // Modals and search block most keys
    if (showHelp || showExcluded || showStatusModal || showAddModal || showEditModal) {
      return;
    }

    // Search mode input handling
    if (isSearchMode) {
      if (key.name === "return") {
        setIsSearchMode(false);
        return;
      }
      if (key.name === "backspace") {
        setSearchQuery((q) => q.slice(0, -1));
        return;
      }
      if (key.ctrl && key.name === "u") {
        setSearchQuery("");
        return;
      }
      if (key.name === "space") {
        setSearchQuery((q) => q + " ");
        return;
      }
      if (key.name && key.name.length === 1 && !key.ctrl && !key.meta) {
        setSearchQuery((q) => q + key.name);
        return;
      }
      return;
    }

    // Pending g for gt / gT / gg
    if (pendingG) {
      setPendingG(false);
      if (pendingGTimerRef.current) clearTimeout(pendingGTimerRef.current);

      if (key.name === "t") {
        moveTab(1);
        return;
      }
      if (key.name === "T") {
        moveTab(-1);
        return;
      }
      if (key.name === "g") {
        handleGoToTop();
        return;
      }
      // If not gt/gT/gg, treat as go to top (fallback)
      handleGoToTop();
      return;
    }

    // Global shortcuts
    if (key.name === "g") {
      setPendingG(true);
      pendingGTimerRef.current = setTimeout(() => {
        setPendingG(false);
        handleGoToTop();
      }, 400);
      return;
    }

    if (key.name === "G") {
      handleGoToBottom();
      return;
    }

    if (key.name === "1") jumpTab(1);
    if (key.name === "2") jumpTab(2);
    if (key.name === "3") jumpTab(3);

    if (key.name === "/") {
      setIsSearchMode(true);
      return;
    }

    if (key.name === "space") {
      setShowPreview((p) => !p);
      return;
    }

    if (key.name === "e") {
      if (activeTab === "urls") {
        handleToggleUrl();
      } else {
        setShowExcluded(true);
      }
      return;
    }

    if (key.name === "n" && activeTab === "urls") {
      handleShowAddUrl();
      return;
    }

    if (key.name === "i" && activeTab === "urls") {
      handleShowEditUrl();
      return;
    }

    if (key.name === "d" && activeTab === "urls") {
      handleDeleteUrl();
      return;
    }

    if (key.name === "s" && activeTab === "urls") {
      if (key.shift) {
        searchUrlRef.current?.scrapeAll();
      } else {
        searchUrlRef.current?.scrapeSelected();
      }
      return;
    }

    if (key.name === "return" || key.name === "enter") {
      handleOpenUrl();
      return;
    }

    if (key.name === "x" && activeTab === "jobs") {
      handleExcludeCompany();
      return;
    }

    if (key.name === "a" && (activeTab === "jobs" || activeTab === "applied")) {
      handleApplyOrChangeStatus();
      return;
    }

    // Navigation
    if (key.name === "j" || key.name === "down") handleMoveDown();
    if (key.name === "k" || key.name === "up") handleMoveUp();
    if (key.ctrl && key.name === "d") handlePageDown();
    if (key.ctrl && key.name === "u") handlePageUp();
  });

  if (!core) {
    return (
      <box flexGrow={1} justifyContent="center" alignItems="center">
        <text fg={COLORS.primary}>Initializing...</text>
      </box>
    );
  }

  const statusMessage =
    activeTab === "jobs"
      ? "j/k:nav /:search Space:preview Enter:url x:exclude e:excluded a:apply ?:help q:quit"
      : activeTab === "urls"
        ? "j/k:nav e:toggle i:edit n:add d:delete s:scrape ?:help q:quit"
        : "j/k:nav /:search Enter:url a:status ?:help q:quit";

  return (
    <CoreContext.Provider value={core}>
      <box
        position="relative"
        flexDirection="column"
        width="100%"
        height="100%"
        backgroundColor={COLORS.bg}
      >
        <Header activeTab={activeTab} onTabChange={setActiveTab} />

        <box flexGrow={1} flexDirection="column">
          {activeTab === "jobs" && (
            <JobListTab
              ref={jobListRef}
              showPreview={showPreview}
              searchQuery={searchQuery}
              onNotification={notify}
              onExcludeCompany={refreshExcluded}
            />
          )}

          {activeTab === "urls" && (
            <SearchUrlTab ref={searchUrlRef} onNotification={notify} />
          )}

          {activeTab === "applied" && (
            <AppliedJobsTab
              ref={appliedRef}
              searchQuery={searchQuery}
              onNotification={notify}
            />
          )}
        </box>

        {isSearchMode && (
          <box
            flexDirection="row"
            height={1}
            backgroundColor={COLORS.bgHighlight}
            paddingX={1}
          >
            <text fg={COLORS.warning}>/</text>
            <input
              value={searchQuery}
              onChange={setSearchQuery}
              width={40}
              focused
              backgroundColor={COLORS.bgHighlight}
              textColor={COLORS.fg}
              cursorColor={COLORS.primary}
            />
            <text fg={COLORS.muted}> Enter: confirm  Esc: cancel</text>
          </box>
        )}

        {notification && (
          <box height={1} paddingX={1} backgroundColor={COLORS.bgHighlight}>
            <text fg={COLORS.warning}>{notification}</text>
          </box>
        )}

        <StatusBar message={statusMessage} />

        {showHelp && (
          <box
            position="absolute"
            left={0}
            top={0}
            width="100%"
            height="100%"
            justifyContent="center"
            alignItems="center"
            backgroundColor={RGBA.fromInts(0, 0, 0, 150)}
            zIndex={100}
          >
            <HelpModal onClose={() => setShowHelp(false)} />
          </box>
        )}

        {showExcluded && (
          <ExcludedCompaniesModal
            companies={excludedCompanies}
            onRemove={async (id) => {
              await core.excludedCompanies.remove(id);
              await refreshExcluded();
              await jobListRef.current?.refresh();
              notify("Company removed from exclusion");
            }}
            onClose={() => setShowExcluded(false)}
          />
        )}

        {showStatusModal && (
          <StatusModal
            currentStatus={statusModalCurrent}
            onSelect={async (status) => {
              if (statusModalJobId != null) {
                try {
                  await core?.jobApplications.transitionStatus(statusModalJobId, status);
                  notify(`Status: ${status ?? "Reset"}`);
                  // Refresh tabs
                  await jobListRef.current?.refresh();
                  await appliedRef.current?.refresh?.();
                } catch (err) {
                  notify(`Failed: ${err}`);
                }
              }
              setShowStatusModal(false);
            }}
            onClose={() => setShowStatusModal(false)}
          />
        )}

        {showAddModal && (
          <box
            position="absolute"
            left={0}
            top={0}
            width="100%"
            height="100%"
            justifyContent="center"
            alignItems="center"
            zIndex={100}
            backgroundColor={RGBA.fromInts(0, 0, 0, 150)}
          >
            <AddSearchUrlModal
              onAdd={async (urlStr, title) => {
                try {
                  await core?.urls.add({ url: urlStr, title: title || undefined });
                  notify("Added new search URL");
                  await searchUrlRef.current?.scrapeSelected?.();
                } catch (err) {
                  notify(`Failed: ${err}`);
                }
                setShowAddModal(false);
              }}
              onClose={() => setShowAddModal(false)}
            />
          </box>
        )}

        {showEditModal && editUrlId != null && editUrlData && (
          <box
            position="absolute"
            left={0}
            top={0}
            width="100%"
            height="100%"
            justifyContent="center"
            alignItems="center"
            zIndex={100}
            backgroundColor={RGBA.fromInts(0, 0, 0, 150)}
          >
            <EditSearchUrlModal
              initialUrl={editUrlData.url}
              initialTitle={editUrlData.title}
              onSave={async (urlStr, title) => {
                try {
                  await core?.urls.update(editUrlId, { url: urlStr, title: title || undefined });
                  notify("Updated search URL");
                  await searchUrlRef.current?.scrapeSelected?.();
                } catch (err) {
                  notify(`Failed: ${err}`);
                }
                setShowEditModal(false);
              }}
              onClose={() => setShowEditModal(false)}
            />
          </box>
        )}
      </box>
    </CoreContext.Provider>
  );
}
