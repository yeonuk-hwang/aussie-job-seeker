import { useState, useCallback, forwardRef, useImperativeHandle, useLayoutEffect } from "react";
import { useTerminalDimensions } from "@opentui/react";
import { spawn } from "child_process";
import { useCore } from "../context/CoreContext.js";
import { useSearchUrls } from "../hooks/useSearchUrls.js";
import { COLORS } from "../lib/constants.js";

function truncate(s: string, n: number): string {
  if (!s) return "";
  if (s.length <= n) return s;
  return s.slice(0, n - 1) + "…";
}

const COLS = {
  enabled: 7,
  platform: 8,
  title: 30,
} as const;

const SEP = " │ ";

function formatUrlHeader(): string {
  const enabled = "Enabled".padEnd(COLS.enabled);
  const platform = "Platform".padEnd(COLS.platform);
  const title = "Title".padEnd(COLS.title);
  return `${enabled}${SEP}${platform}${SEP}${title}${SEP}URL`;
}

function formatUrlLine(url: any, urlWidth: number): string {
  const enabled = (url.enabled ? "[✓]" : "[✗]").padEnd(COLS.enabled);
  const platform = (url.platform || "N/A").padEnd(COLS.platform);
  const title = truncate(url.title || "N/A", COLS.title - 2).padEnd(COLS.title);
  const urlStr = truncate(url.url, urlWidth);
  return `${enabled}${SEP}${platform}${SEP}${title}${SEP}${urlStr}`;
}

export interface SearchUrlTabHandle {
  toggle: () => Promise<void>;
  deleteUrl: () => Promise<void>;
  scrapeSelected: () => Promise<void>;
  scrapeAll: () => Promise<void>;
  openUrl: () => void;
  refresh: () => Promise<void>;
  getSelectedUrl: () => { id: number; url: string; title: string | null; platform: string; enabled: boolean } | null;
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

    const { height, width } = useTerminalDimensions();
    const visibleCount = Math.max(5, height - 5);
    const [scrollOffset, setScrollOffset] = useState(0);

    const fixedWidth = COLS.enabled + COLS.platform + COLS.title + SEP.length * 3;
    const urlColWidth = Math.max(20, width - fixedWidth - 4);

    const clampIndex = useCallback(
      (idx: number) => Math.max(0, Math.min(urls.length - 1, idx)),
      [urls.length],
    );

    // Clamp selectedIndex when urls shrinks or empties
    useLayoutEffect(() => {
      setSelectedIndex((current) => {
        if (urls.length === 0) return 0;
        return Math.min(current, urls.length - 1);
      });
    }, [urls.length]);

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

    useImperativeHandle(
      ref,
      () => ({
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
        getSelectedUrl: () => {
          const url = urls[selectedIndex];
          if (!url) return null;
          return {
            id: url.id,
            url: url.url,
            title: url.title ?? null,
            platform: url.platform,
            enabled: !!url.enabled,
          };
        },
        openUrl: () => {
          const url = urls[selectedIndex];
          if (!url) return;
          const command =
            process.platform === "darwin"
              ? "open"
              : process.platform === "win32"
                ? "start"
                : "xdg-open";
          const proc = spawn(command, [url.url], {
            stdio: "ignore",
            detached: true,
          });
          proc.unref();
          onNotification(`Opened ${url.url}`);
        },
        refresh,
        moveDown: () => setSelectedIndex((i) => clampIndex(i + 1)),
        moveUp: () => setSelectedIndex((i) => clampIndex(i - 1)),
        pageDown: (pageSize: number) =>
          setSelectedIndex((i) => clampIndex(i + pageSize)),
        pageUp: (pageSize: number) =>
          setSelectedIndex((i) => clampIndex(i - pageSize)),
        goToTop: () => setSelectedIndex(0),
        goToBottom: () => setSelectedIndex(clampIndex(99999)),
      }),
      [urls, selectedIndex, clampIndex, core, onNotification, refresh],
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
        <box height={1} paddingX={1}>
          <text fg={COLORS.muted}>
            {formatUrlHeader()}
          </text>
        </box>

        <box flexDirection="row" flexGrow={1}>
          <box flexGrow={1} flexDirection="column">
            {visibleUrls.map((url, i) => {
              const actualIndex = scrollOffset + i;
              const isSelected = actualIndex === selectedIndex;
              const line = formatUrlLine(url, urlColWidth);
              return (
                <box
                  key={url.id}
                  flexDirection="row"
                  height={1}
                  onMouseDown={() => setSelectedIndex(actualIndex)}
                >
                  <text
                    fg={isSelected ? COLORS.primary : COLORS.fg}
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

        <box height={1} paddingX={1}>
          <text fg={COLORS.muted}>e: toggle  i: edit  n: add  d: delete  s: scrape  S: scrape all</text>
        </box>
      </box>
    );
  },
);
