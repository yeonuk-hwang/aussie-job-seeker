import { useState, useCallback, useLayoutEffect, useMemo, useEffect, useRef } from "react";
import { useKeyboard } from "@opentui/react";
import type { ExcludedCompany } from "@job-seeker/core";
import { COLORS } from "../lib/constants.js";
import { handleExcludedModalKey } from "../lib/excludedModalKeyboard.js";
import { filterCompanies } from "../lib/filterCompanies.js";

interface ExcludedCompaniesModalProps {
  companies: ExcludedCompany[];
  onRemove: (id: number) => void;
  onClose: () => void;
}

export function ExcludedCompaniesModal({
  companies,
  onRemove,
  onClose,
}: ExcludedCompaniesModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [isSearchActive, setIsSearchActive] = useState(false);

  const filtered = useMemo(() => {
    return filterCompanies(companies, query);
  }, [query, companies]);

  // Reset selected index when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Clamp selected index when filtered list shrinks
  useEffect(() => {
    setSelectedIndex((i) => Math.max(0, Math.min(filtered.length - 1, i)));
  }, [filtered.length]);

  // Auto-close when all items are removed (skip initial render)
  const hasMountedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (filtered.length === 0) {
      onCloseRef.current();
    }
  }, [filtered.length]);

  useKeyboard((key) => {
    const result = handleExcludedModalKey(
      key,
      { selectedIndex, query, isSearchActive },
      filtered,
    );

    if (result.type === "close") {
      onClose();
      return;
    }
    if (result.type === "remove") {
      onRemove(result.id);
      return;
    }
    if (result.type === "state") {
      setSelectedIndex(result.state.selectedIndex);
      setQuery(result.state.query);
      setIsSearchActive(result.state.isSearchActive);
    }
  });

  // Windowing (prevents vertical overflow)
  const totalHeight = Math.min(20, Math.max(8, filtered.length + 5 + (isSearchActive ? 1 : 0)));
  const listAreaHeight = Math.max(3, totalHeight - 5 - (isSearchActive ? 1 : 0));
  const maxScrollOffset = Math.max(0, filtered.length - listAreaHeight);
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

  const visibleItems: Array<{ company: ExcludedCompany; index: number }> = [];
  const end = Math.min(filtered.length, scrollOffset + listAreaHeight);
  for (let i = scrollOffset; i < end; i++) {
    visibleItems.push({ company: filtered[i]!, index: i });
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
    >
      <box
        flexDirection="column"
        width={60}
        height={totalHeight}
        border
        borderColor={COLORS.warning}
        backgroundColor={COLORS.bg}
        padding={1}
      >
        <text fg={COLORS.warning}>
          <strong>Excluded Companies</strong> ({filtered.length})
        </text>
        <box height={1} />
        {isSearchActive ? (
          <box height={1} flexDirection="row">
            <text fg={COLORS.warning}>/</text>
            <text fg={COLORS.fg}>{query}</text>
            <text fg={COLORS.muted}> j/k:nav Enter:remove Esc:exit</text>
          </box>
        ) : (
          <box height={1}>
            <text fg={COLORS.muted}>/:search j/k:nav Enter:remove Esc:close</text>
          </box>
        )}
        {filtered.length === 0 ? (
          <box flexGrow={1} justifyContent="center" alignItems="center">
            <text fg={COLORS.muted}>No excluded companies</text>
          </box>
        ) : (
          <box flexDirection="column" flexGrow={1} height={listAreaHeight}>
            {visibleItems.map(({ company, index }) => {
              const isSelected = index === selectedIndex;
              return (
                <box
                  key={company.id}
                  flexDirection="row"
                  height={1}
                  backgroundColor={isSelected ? COLORS.primary : undefined}
                  onMouseDown={() => setSelectedIndex(index)}
                >
                  <text fg={isSelected ? COLORS.bg : COLORS.fg}>
                    {isSelected ? "> " : "  "}
                    {company.company_name} (excluded: {new Date(company.excluded_at).toLocaleDateString()})
                  </text>
                </box>
              );
            })}
          </box>
        )}
        <box height={1} />
        <text fg={COLORS.muted}>
          Enter: include (remove)  Esc: close  j/k: nav
        </text>
      </box>
    </box>
  );
}
