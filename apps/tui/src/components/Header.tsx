import { TABS, COLORS } from "../lib/constants.js";
import type { TabId } from "../lib/constants.js";

interface HeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  return (
    <box
      flexDirection="row"
      height={1}
      backgroundColor={COLORS.bgHighlight}
    >
      {TABS.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <box
            key={tab.id}
            paddingX={2}
            onMouseDown={() => onTabChange(tab.id)}
          >
            <text
              fg={isActive ? COLORS.primary : COLORS.muted}
              backgroundColor={isActive ? COLORS.bg : undefined}
            >
              {isActive ? <strong>[{tab.key}] {tab.label}</strong> : `[${tab.key}] ${tab.label}`}
            </text>
          </box>
        );
      })}
    </box>
  );
}
