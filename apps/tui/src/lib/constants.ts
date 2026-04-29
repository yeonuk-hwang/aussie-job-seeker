export const TABS = [
  { id: "jobs", label: "Job Listings", key: "1" },
  { id: "urls", label: "Search URLs", key: "2" },
  { id: "applied", label: "Applied Jobs", key: "3" },
  { id: "generated", label: "Generated Docs", key: "4" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

export const COLORS = {
  primary: "#7aa2f7",
  secondary: "#bb9af7",
  success: "#9ece6a",
  warning: "#e0af68",
  error: "#f7768e",
  muted: "#565f89",
  bg: "#1a1b26",
  bgHighlight: "#24283b",
  fg: "#c0caf5",
  selection: "#2e3c64",
  selectionFg: "#a9b1d6",
} as const;
