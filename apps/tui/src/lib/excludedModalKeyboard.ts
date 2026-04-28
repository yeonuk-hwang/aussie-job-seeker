import type { ExcludedCompany } from "@aussie-job-seeker/core";

export interface ExcludedModalState {
  selectedIndex: number;
  query: string;
  isSearchActive: boolean;
}

export type ExcludedModalAction =
  | { type: "state"; state: ExcludedModalState }
  | { type: "remove"; id: number }
  | { type: "close" };

export function handleExcludedModalKey(
  key: { name: string; ctrl?: boolean; meta?: boolean },
  state: ExcludedModalState,
  filtered: ExcludedCompany[],
): ExcludedModalAction {
  const clamp = (idx: number) => Math.max(0, Math.min(filtered.length - 1, idx));

  if (state.isSearchActive) {
    if (key.name === "escape" || (key.ctrl && key.name === "c")) {
      return { type: "state", state: { ...state, isSearchActive: false } };
    }
    if (key.name === "return" || key.name === "enter") {
      const company = filtered[state.selectedIndex];
      if (company) {
        return { type: "remove", id: company.id };
      }
      return { type: "state", state };
    }
    if (key.name === "backspace") {
      return { type: "state", state: { ...state, query: state.query.slice(0, -1) } };
    }
    if (key.ctrl && key.name === "u") {
      return { type: "state", state: { ...state, query: "" } };
    }
    if (key.name && key.name.length === 1 && !key.ctrl && !key.meta) {
      return { type: "state", state: { ...state, query: state.query + key.name } };
    }
    if (key.name === "j" || key.name === "down") {
      return { type: "state", state: { ...state, selectedIndex: clamp(state.selectedIndex + 1) } };
    }
    if (key.name === "k" || key.name === "up") {
      return { type: "state", state: { ...state, selectedIndex: clamp(state.selectedIndex - 1) } };
    }
    return { type: "state", state };
  }

  if (key.name === "escape" || key.name === "q") {
    return { type: "close" };
  }
  if (key.name === "j" || key.name === "down") {
    return { type: "state", state: { ...state, selectedIndex: clamp(state.selectedIndex + 1) } };
  }
  if (key.name === "k" || key.name === "up") {
    return { type: "state", state: { ...state, selectedIndex: clamp(state.selectedIndex - 1) } };
  }
  if (key.name === "return" || key.name === "enter") {
    const company = filtered[state.selectedIndex];
    if (company) {
      return { type: "remove", id: company.id };
    }
    return { type: "state", state };
  }
  if (key.name === "/" && !state.isSearchActive) {
    return { type: "state", state: { ...state, isSearchActive: true } };
  }
  return { type: "state", state };
}
