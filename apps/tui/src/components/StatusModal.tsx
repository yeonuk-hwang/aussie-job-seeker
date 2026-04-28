import { useState, useEffect, useCallback, useLayoutEffect, useMemo } from "react";
import { useKeyboard } from "@opentui/react";
import { RGBA } from "@opentui/core";
import { useCore } from "../context/CoreContext.js";
import { COLORS } from "../lib/constants.js";
import type { ApplicationStatus } from "@aussie-job-seeker/core";
import Fuse from "fuse.js";

function truncate(s: string, n: number): string {
  if (!s) return "";
  if (s.length <= n) return s;
  return s.slice(0, n - 1) + "…";
}

interface StatusModalProps {
  currentStatus: string | null;
  onSelect: (status: string | null) => void;
  onClose: () => void;
}

export function StatusModal({ currentStatus, onSelect, onClose }: StatusModalProps) {
  const core = useCore();
  const [statuses, setStatuses] = useState<ApplicationStatus[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStatuses = async () => {
      try {
        const list = await core.applicationStatuses.list();
        setStatuses(list);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    };
    fetchStatuses();
  }, [core]);

  const fuse = useMemo(
    () =>
      new Fuse(statuses, {
        keys: ["name", "display_name"],
        threshold: 0.4,
      }),
    [statuses],
  );

  const filtered = useMemo(() => {
    if (!query) return statuses;
    return fuse.search(query).map((r) => r.item);
  }, [query, statuses, fuse]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Pre-select current status
  useEffect(() => {
    if (currentStatus && filtered.length > 0) {
      const idx = filtered.findIndex((s) => s.name === currentStatus);
      if (idx !== -1) setSelectedIndex(idx + 1); // +1 because Reset is at index 0
    }
  }, [currentStatus, filtered.length]);

  const clampIndex = useCallback(
    (idx: number) => Math.max(0, Math.min(filtered.length, idx)), // +1 for Reset option
    [filtered.length],
  );

  useKeyboard((key) => {
    if (isAdding) {
      if (key.name === "escape" || (key.ctrl && key.name === "c")) {
        setIsAdding(false);
        setNewName("");
        return;
      }
      if (key.name === "return") {
        const name = newName.trim();
        if (name) {
          core.applicationStatuses
            .add(name)
            .then((created) => {
              setStatuses((prev) => [...prev, created]);
              onSelect(created.name);
            })
            .catch(() => {
              // ignore errors
            });
        }
        setIsAdding(false);
        setNewName("");
        return;
      }
      if (key.name === "backspace") {
        setNewName((n) => n.slice(0, -1));
        return;
      }
      if (key.name && key.name.length === 1 && !key.ctrl && !key.meta) {
        setNewName((n) => n + key.name);
        return;
      }
      return;
    }

    if (key.name === "escape" || (key.ctrl && key.name === "c")) {
      if (isSearchActive) {
        setIsSearchActive(false);
        return;
      }
      onClose();
      return;
    }

    if (key.name === "return" || key.name === "enter") {
      if (selectedIndex === 0) {
        onSelect(null); // Reset
      } else {
        const status = filtered[selectedIndex - 1];
        if (status) {
          onSelect(status.name);
        }
      }
      return;
    }

    // Activate search mode with /
    if (key.name === "/" && !isSearchActive) {
      setIsSearchActive(true);
      return;
    }

    if (isSearchActive) {
      if (key.name === "backspace") {
        setQuery((q) => q.slice(0, -1));
        return;
      }
      if (key.ctrl && key.name === "u") {
        setQuery("");
        return;
      }
      if (key.name === "space") {
        setQuery((q) => q + " ");
        return;
      }
      if (key.name && key.name.length === 1 && !key.ctrl && !key.meta) {
        setQuery((q) => q + key.name);
        return;
      }
    } else {
      if (key.name === "n") {
        setIsAdding(true);
        setNewName("");
        return;
      }
    }

    if (isSearchActive) {
      if ((key.ctrl && key.name === "n") || key.name === "down") {
        setSelectedIndex((i) => clampIndex(i + 1));
        return;
      }
      if ((key.ctrl && key.name === "p") || key.name === "up") {
        setSelectedIndex((i) => clampIndex(i - 1));
        return;
      }
    } else {
      if (key.name === "j" || key.name === "down") {
        setSelectedIndex((i) => clampIndex(i + 1));
        return;
      }
      if (key.name === "k" || key.name === "up") {
        setSelectedIndex((i) => clampIndex(i - 1));
        return;
      }
    }
  });

  // --- Windowing for list (prevents vertical overflow) ---
  const totalHeight = Math.min(20, Math.max(8, filtered.length + 5));
  const textWidth = 56; // modal width 60 - border(2) - padding(2)
  // Modal inner layout: border-top(1) + title(1) + query-margin(1) + query(1) + list + border-bottom(1)
  const listAreaHeight = Math.max(3, totalHeight - 5);
  const totalItems = 1 + filtered.length; // Reset + filtered statuses
  const maxScrollOffset = Math.max(0, totalItems - listAreaHeight);
  const [scrollOffset, setScrollOffset] = useState(0);

  useLayoutEffect(() => {
    setScrollOffset((off) => {
      if (selectedIndex < off) return selectedIndex;
      if (selectedIndex >= off + listAreaHeight) {
        return Math.min(maxScrollOffset, selectedIndex - listAreaHeight + 1);
      }
      return off;
    });
  }, [selectedIndex, listAreaHeight, maxScrollOffset]);

  // Build visible items from scrollOffset
  const visibleItems: Array<
    | { type: "reset" }
    | { type: "status"; status: ApplicationStatus; index: number }
  > = [];
  const end = Math.min(totalItems, scrollOffset + listAreaHeight);
  for (let i = scrollOffset; i < end; i++) {
    if (i === 0) {
      visibleItems.push({ type: "reset" });
    } else {
      visibleItems.push({ type: "status", status: filtered[i - 1]!, index: i });
    }
  }

  return (
    <box
      position="absolute"
      left={0}
      top={0}
      width="100%"
      height="100%"
      justifyContent="center"
      alignItems="center"
      zIndex={200}
      backgroundColor={RGBA.fromInts(0, 0, 0, 150)}
    >
      <box
        width={60}
        height={totalHeight}
        border
        borderColor={COLORS.primary}
        flexDirection="column"
      backgroundColor={RGBA.fromInts(26, 27, 38, 160)}
      >
        <box height={1} paddingX={1}>
          <text fg={COLORS.primary} bold>
            {truncate(isAdding ? "New Status" : "Select Status", textWidth)}
          </text>
        </box>

        {isAdding ? (
          <box flexDirection="column" paddingX={1} flexGrow={1}>
            <box height={1} marginTop={1}>
              <text fg={COLORS.fg}>Name: {newName}</text>
            </box>
            <box height={1} marginTop={1}>
              <text fg={COLORS.muted}>Enter: save  Esc: cancel</text>
            </box>
          </box>
        ) : (
          <>
            <box height={1} paddingX={1} marginTop={1} flexDirection="row">
              {isSearchActive ? (
                <>
                  <text fg={COLORS.warning}>/</text>
                  <text fg={COLORS.fg}>{query}</text>
                  <text fg={COLORS.muted}>
                    {" "}
                    ^n/^p:nav Enter:select Esc:exit-search
                  </text>
                </>
              ) : (
                <text fg={COLORS.muted}>
                  j/k:nav Enter:select n:new /:search Esc:close
                </text>
              )}
            </box>

            {loading ? (
              <box flexGrow={1} justifyContent="center" alignItems="center">
                <text fg={COLORS.muted}>Loading...</text>
              </box>
            ) : filtered.length === 0 && query ? (
              <box flexGrow={1} justifyContent="center" alignItems="center">
                <text fg={COLORS.muted}>No matches. Press n to create.</text>
              </box>
            ) : (
              <box
                flexDirection="column"
                flexGrow={1}
                paddingX={1}
                height={listAreaHeight}
              >
                {visibleItems.map((item) => {
                  if (item.type === "reset") {
                    return (
                      <box key="reset" height={1} flexDirection="row">
                        <text
                          fg={
                            selectedIndex === 0
                              ? COLORS.primary
                              : currentStatus === null
                                ? COLORS.success
                                : COLORS.fg
                          }
                          bold={selectedIndex === 0}
                        >
                          {truncate(
                            `${currentStatus === null ? "● " : "  "}Reset (Not Applied)${currentStatus === null ? " (current)" : ""}`,
                            textWidth,
                          )}
                        </text>
                      </box>
                    );
                  }
                  const { status, index } = item;
                  const isSelected = index === selectedIndex;
                  const isCurrent = status.name === currentStatus;
                  const label = `${isCurrent ? "● " : "  "}${status.display_name}${isCurrent ? " (current)" : ""}`;
                  return (
                    <box key={status.name} height={1} flexDirection="row">
                      <text
                        fg={
                          isSelected
                            ? COLORS.primary
                            : isCurrent
                              ? COLORS.success
                              : COLORS.fg
                        }
                        bold={isSelected}
                      >
                        {truncate(label, textWidth)}
                      </text>
                    </box>
                  );
                })}
              </box>
            )}
          </>
        )}
      </box>
    </box>
  );
}
