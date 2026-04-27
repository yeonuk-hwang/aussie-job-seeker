import { useState, useCallback, forwardRef, useImperativeHandle, useLayoutEffect } from "react";
import { useTerminalDimensions } from "@opentui/react";
import { useCore } from "../context/CoreContext.js";
import { useSearchUrls } from "../hooks/useSearchUrls.js";
import { COLORS } from "../lib/constants.js";
import { AddSearchUrlModal } from "./AddSearchUrlModal.js";

export interface SearchUrlTabHandle {
  toggle: () => Promise<void>;
  deleteUrl: () => Promise<void>;
  scrapeSelected: () => Promise<void>;
  scrapeAll: () => Promise<void>;
  showAddModal: () => void;
  moveDown: () => void;
  moveUp: () => void;
  pageDown: (pageSize: number) => void;
  pageUp: (pageSize: number) => void;
  goToTop: () => void;
  goToBottom: () => void;
}

interface SearchUrlTabProps {
  onNotification: (msg: string) => void;
}

export const SearchUrlTab = forwardRef<SearchUrlTabHandle, SearchUrlTabProps>(
  function SearchUrlTab({ onNotification }, ref) {
    const core = useCore();
    const { urls, loading, error, refresh } = useSearchUrls(
      useCallback(async () => {
        const items = await core.urls.list();
        return items as any[];
      }, [core]),
    );
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [showAddModal, setShowAddModal] = useState(false);

    const { height } = useTerminalDimensions();
    const visibleCount = Math.max(5, height - 5); // header(1) + colHeader(1) + status(1) + margins(2)
    const [scrollOffset, setScrollOffset] = useState(0);

    const clampIndex = useCallback(
      (idx: number) => Math.max(0, Math.min(urls.length - 1, idx)),
      [urls.length],
    );

    // Sync scrollOffset with selectedIndex — useLayoutEffect prevents flicker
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

    useImperativeHandle(ref, () => ({
      toggle: async () => {
        const url = urls[selectedIndex];
        if (!url) return;
        try {
          await core.urls.toggle(url.id);
          onNotification(`Toggled URL ${url.id}`);
          await refresh();
        } catch (err) {
          onNotification(`Failed: ${err}`);
        }
      },
      deleteUrl: async () => {
        const url = urls[selectedIndex];
        if (!url) return;
        try {
          await core.urls.delete(url.id);
          onNotification(`Deleted URL ${url.id}`);
          await refresh();
          setSelectedIndex((i) => clampIndex(i));
        } catch (err) {
          onNotification(`Failed: ${err}`);
        }
      },
      scrapeSelected: async () => {
        const url = urls[selectedIndex];
        if (!url) return;
        onNotification(`Scraping URL ${url.id}...`);
        try {
          const result = await core.scraping.scrape(url.id);
          onNotification(
            `Scraped ${url.id}: ${result.savedCount}/${result.newJobsCount} saved`,
          );
          await refresh();
        } catch (err) {
          onNotification(`Scrape failed: ${err}`);
        }
      },
      scrapeAll: async () => {
        onNotification("Scraping all enabled URLs...");
        try {
          const results = await core.scraping.scrapeAllEnabled();
          const totalSaved = results.reduce((s, r) => s + r.savedCount, 0);
          const totalNew = results.reduce((s, r) => s + r.newJobsCount, 0);
          onNotification(
            `Scraped ${results.length} URLs: ${totalSaved}/${totalNew} saved`,
          );
          await refresh();
        } catch (err) {
          onNotification(`Scrape failed: ${err}`);
        }
      },
      showAddModal: () => setShowAddModal(true),
      moveDown: () => setSelectedIndex((i) => clampIndex(i + 1)),
      moveUp: () => setSelectedIndex((i) => clampIndex(i - 1)),
      pageDown: (pageSize: number) =>
        setSelectedIndex((i) => clampIndex(i + pageSize)),
      pageUp: (pageSize: number) =>
        setSelectedIndex((i) => clampIndex(i - pageSize)),
      goToTop: () => setSelectedIndex(0),
      goToBottom: () => setSelectedIndex(clampIndex(99999)),
    }));

    const handleAdd = useCallback(
      async (urlStr: string, title: string) => {
        try {
          await core.urls.add({ url: urlStr, title: title || undefined });
          onNotification("Added new search URL");
          await refresh();
          setShowAddModal(false);
        } catch (err) {
          onNotification(`Failed: ${err}`);
        }
      },
      [core, refresh, onNotification],
    );

    if (loading) {
      return (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.primary}>Loading URLs...</text>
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

    const visibleUrls = urls.slice(scrollOffset, scrollOffset + visibleCount);
    const showScrollbar = urls.length > visibleCount;

    const scrollbarChars: string[] = [];
    if (showScrollbar) {
      const ratio = visibleCount / urls.length;
      const thumbSize = Math.max(1, Math.floor(ratio * visibleCount));
      const maxScrollOffset = urls.length - visibleCount;
      const scrollRatio = maxScrollOffset > 0 ? scrollOffset / maxScrollOffset : 0;
      const thumbStart = Math.floor(scrollRatio * (visibleCount - thumbSize));
      for (let i = 0; i < visibleCount; i++) {
        scrollbarChars.push(i >= thumbStart && i < thumbStart + thumbSize ? "█" : "░");
      }
    }

    return (
      <box flexDirection="column" flexGrow={1}>
        <box paddingX={1} height={1}>
          <text fg={COLORS.primary} bold>
            Search URLs: {urls.length}
          </text>
        </box>
        <box height={1} paddingX={1} backgroundColor={COLORS.bgHighlight}>
          <text fg={COLORS.muted}>
            {"Enabled │ Platform │ Title                │ URL"}
          </text>
        </box>

        <box flexDirection="row" flexGrow={1}>
          <box flexGrow={1} flexDirection="column">
            {visibleUrls.map((url, i) => {
              const actualIndex = scrollOffset + i;
              const isSelected = actualIndex === selectedIndex;
              const enabled = url.enabled ? "✓" : "✗";
              const line = `${enabled} ${(url.platform || "N/A").padEnd(8)} │ ${(url.title || "N/A").padEnd(20)} │ ${url.url}`;
              return (
                <box
                  key={url.id}
                  flexDirection="row"
                  height={1}
                  backgroundColor={isSelected ? COLORS.primary : undefined}
                  onMouseDown={() => setSelectedIndex(actualIndex)}
                >
                  <text fg={isSelected ? COLORS.bg : COLORS.fg}>{line}</text>
                </box>
              );
            })}
          </box>

          {showScrollbar && (
            <box width={1} flexDirection="column" backgroundColor={COLORS.bgHighlight}>
              {scrollbarChars.map((ch, i) => (
                <text key={i} fg={COLORS.muted}>{ch}</text>
              ))}
            </box>
          )}
        </box>

        <box height={1} paddingX={1}>
          <text fg={COLORS.muted}>e: toggle  n: add  d: delete  s: scrape  S: scrape all</text>
        </box>

        {showAddModal && (
          <box
            position="absolute"
            left={0}
            top={0}
            width="100%"
            height="100%"
            justifyContent="center"
            alignItems="center"
            backgroundColor="rgba(0,0,0,0.3)"
            zIndex={100}
          >
            <AddSearchUrlModal
              onAdd={handleAdd}
              onClose={() => setShowAddModal(false)}
            />
          </box>
        )}
      </box>
    );
  },
);
