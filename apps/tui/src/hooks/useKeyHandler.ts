import { useCallback } from "react";
import type { AppState } from "./useAppState.js";

export interface KeyHandlers {
  enterSearch: () => void;
  commitSearch: () => void;
  cancelSearch: () => void;
  updateDraft: (draft: string) => void;
  moveDown: () => void;
  moveUp: () => void;
  pageDown: () => void;
  pageUp: () => void;
  goToTop: () => void;
  goToBottom: () => void;
  togglePreview: () => void;
  toggleHelp: () => void;
  markAsApplied: () => void;
  unmarkApplied: () => void;
  copyDescription: () => void;
  openUrl: () => void;
  quit: () => void;
  selectIndex: (index: number) => void;
}

export function useKeyHandler(
  state: AppState,
  handlers: KeyHandlers,
) {
  return useCallback((input: string, key: {
    upArrow?: boolean;
    downArrow?: boolean;
    leftArrow?: boolean;
    rightArrow?: boolean;
    return?: boolean;
    escape?: boolean;
    ctrl?: boolean;
    meta?: boolean;
    shift?: boolean;
    backspace?: boolean;
    tab?: boolean;
    pageDown?: boolean;
    pageUp?: boolean;
  }) => {
    if (state.showHelp) {
      if (input === "q" || key.escape) {
        handlers.toggleHelp();
      }
      return;
    }

    // SEARCH MODE: only handle typing, BS, Enter, Esc
    if (state.isSearchMode) {
      // Escape: cancel search, restore previous filter
      if (key.escape) {
        handlers.cancelSearch();
        return;
      }
      // Enter: commit search, stay in NORMAL mode with filter applied
      if (key.return) {
        handlers.commitSearch();
        return;
      }
      // Backspace / DEL: delete last char
      if (key.backspace || input === "\x7f") {
        handlers.updateDraft(state.draftQuery.slice(0, -1));
        return;
      }
      // Ctrl+u: clear draft
      if (key.ctrl && input === "u") {
        handlers.updateDraft("");
        return;
      }
      // Printable char: append to draft
      if (input && input.length === 1 && !key.ctrl && !key.meta) {
        handlers.updateDraft(state.draftQuery + input);
        return;
      }
      // All other keys (j/k/arrows/p/a/u/y etc.) fall through to NORMAL mode
    }

    if (state.loading || state.error) return;

    // QUIT
    if ((key.escape && !state.isSearchMode) || input === "q") {
      handlers.quit();
      return;
    }

    // HELP
    if (input === "h") {
      handlers.toggleHelp();
      return;
    }

    // NAVIGATION
    if (key.downArrow || input === "j") handlers.moveDown();
    if (key.upArrow || input === "k") handlers.moveUp();
    if (key.ctrl && input === "d") handlers.pageDown();
    if (key.ctrl && input === "u") handlers.pageUp();
    if (input === "g") handlers.goToTop();
    if (input === "G") handlers.goToBottom();

    // VIEW
    if (input === "p") handlers.togglePreview();

    // SEARCH
    if (input === "/" && !state.isSearchMode) {
      handlers.enterSearch();
      return;
    }

    // ACTIONS
    if (key.return) handlers.openUrl();
    if (input === "o") handlers.openUrl();
    if (input === "a") handlers.markAsApplied();
    if (input === "u") handlers.unmarkApplied();
    if (input === "y") handlers.copyDescription();
  }, [state.showHelp, state.isSearchMode, state.loading, state.error, state.draftQuery, handlers]);
}