import { COLORS } from "../lib/constants.js";

interface HelpModalProps {
  onClose: () => void;
}

export function HelpModal({ onClose }: HelpModalProps) {
  const shortcuts = [
    { category: "Navigation", items: [
      { keys: "j / k", action: "Move down / up" },
      { keys: "Ctrl+d / Ctrl+u", action: "Page down / up" },
      { keys: "gg / G", action: "Go to top / bottom" },
    ]},
    { category: "Tabs", items: [
      { keys: "gt / gT", action: "Next / previous tab" },
      { keys: "1 / 2 / 3 / 4", action: "Jump to tab" },
    ]},
    { category: "View", items: [
      { keys: "Space", action: "Toggle preview pane" },
      { keys: "/", action: "Search jobs" },
    ]},
    { category: "Actions", items: [
      { keys: "Enter", action: "Open job URL / output dir" },
      { keys: "x", action: "Exclude current company" },
      { keys: "e", action: "Show excluded companies" },
      { keys: "a", action: "Apply job / change status" },
      { keys: "c", action: "Generate CV + Cover Letter" },
      { keys: "d", action: "Delete generated doc (in Generated Docs)" },
      { keys: "D", action: "Clear all generated docs (in Generated Docs)" },
    ]},
    { category: "General", items: [
      { keys: "?", action: "Toggle this help" },
      { keys: "q / Esc", action: "Quit" },
    ]},
  ];

  return (
    <box
      flexDirection="column"
      width={70}
      height={24}
      border
      borderColor={COLORS.secondary}
      backgroundColor={COLORS.bg}
      padding={1}
    >
      <text fg={COLORS.secondary}>
        <strong>Keyboard Shortcuts</strong>
      </text>
      <box height={1} />
      {shortcuts.map((section) => (
        <box key={section.category} flexDirection="column" marginBottom={1}>
          <text fg={COLORS.primary}>
            <strong>{section.category}</strong>
          </text>
          {section.items.map((item) => (
            <box key={item.keys} flexDirection="row" height={1}>
              <text fg={COLORS.warning} width={20}>{item.keys}</text>
              <text fg={COLORS.fg}>{item.action}</text>
            </box>
          ))}
        </box>
      ))}
      <box height={1} />
      <text fg={COLORS.muted}>Press Esc or q to close</text>
    </box>
  );
}
