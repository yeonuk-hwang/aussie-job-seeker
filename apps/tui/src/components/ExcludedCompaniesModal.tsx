import { useState, useCallback } from "react";
import { useKeyboard } from "@opentui/react";
import type { ExcludedCompany } from "@job-seeker/core";
import { COLORS } from "../lib/constants.js";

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

  const clampIndex = useCallback(
    (idx: number) => Math.max(0, Math.min(companies.length - 1, idx)),
    [companies.length],
  );

  useKeyboard((key) => {
    if (key.name === "escape" || key.name === "q") {
      onClose();
      return;
    }
    if (key.name === "j" || key.name === "down") {
      setSelectedIndex((i) => clampIndex(i + 1));
      return;
    }
    if (key.name === "k" || key.name === "up") {
      setSelectedIndex((i) => clampIndex(i - 1));
      return;
    }
    if (key.name === "return" || key.name === "enter") {
      const company = companies[selectedIndex];
      if (company) {
        onRemove(company.id);
        if (companies.length <= 1) {
          onClose();
        }
      }
      return;
    }
  });

  return (
    <box
      flexDirection="column"
      width={60}
      height={20}
      border
      borderColor={COLORS.warning}
      backgroundColor={COLORS.bg}
      padding={1}
    >
      <text fg={COLORS.warning}>
        <strong>Excluded Companies</strong> ({companies.length})
      </text>
      <box height={1} />
      {companies.length === 0 ? (
        <box flexGrow={1} justifyContent="center" alignItems="center">
          <text fg={COLORS.muted}>No excluded companies</text>
        </box>
      ) : (
        <scrollbox flexGrow={1} style={{
          rootOptions: { backgroundColor: COLORS.bg },
          wrapperOptions: { backgroundColor: COLORS.bg },
          viewportOptions: { backgroundColor: COLORS.bg },
          contentOptions: { backgroundColor: COLORS.bg },
          scrollbarOptions: {
            showArrows: true,
            trackOptions: {
              foregroundColor: COLORS.primary,
              backgroundColor: COLORS.bgHighlight,
            },
          },
        }}>
          <box flexDirection="column">
            {companies.map((company, index) => {
              const isSelected = index === selectedIndex;
              return (
                <box
                  key={company.id}
                  flexDirection="row"
                  height={1}
                  backgroundColor={isSelected ? COLORS.primary : undefined}
                  onMouseDown={() => setSelectedIndex(index)}
                >
                  <text
                    fg={isSelected ? COLORS.bg : COLORS.fg}
                  >
                    {isSelected ? "> " : "  "}
                    {company.company_name} (excluded: {new Date(company.excluded_at).toLocaleDateString()})
                  </text>
                </box>
              );
            })}
          </box>
        </scrollbox>
      )}
      <box height={1} />
      <text fg={COLORS.muted}>
        Enter: include (remove)  Esc: close  j/k: nav
      </text>
    </box>
  );
}
