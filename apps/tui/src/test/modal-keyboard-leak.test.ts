import { test, expect, describe } from "bun:test";

// Simulate App.tsx keyboard handler's modal-guard logic
function shouldBlockKey(
  showHelp: boolean,
  showExcluded: boolean,
  showStatusModal: boolean,
  showAddModal: boolean,
  isSearchMode: boolean,
): boolean {
  // BEFORE FIX: missing showAddModal check
  return showHelp || showExcluded || showStatusModal || isSearchMode;
}

function shouldBlockKeyFixed(
  showHelp: boolean,
  showExcluded: boolean,
  showStatusModal: boolean,
  showAddModal: boolean,
  isSearchMode: boolean,
): boolean {
  // AFTER FIX: all modal states checked
  return showHelp || showExcluded || showStatusModal || showAddModal || isSearchMode;
}

describe("Modal keyboard event leak bug", () => {
  test("BUG: AddSearchUrlModal open but background keys NOT blocked", () => {
    const blocked = shouldBlockKey(false, false, false, true, false);
    expect(blocked).toBe(false); // BUG: should be true
  });

  test("FIXED: AddSearchUrlModal open blocks background keys", () => {
    const blocked = shouldBlockKeyFixed(false, false, false, true, false);
    expect(blocked).toBe(true);
  });

  test("FIXED: other modals still block correctly", () => {
    expect(shouldBlockKeyFixed(true, false, false, false, false)).toBe(true);
    expect(shouldBlockKeyFixed(false, true, false, false, false)).toBe(true);
    expect(shouldBlockKeyFixed(false, false, true, false, false)).toBe(true);
    expect(shouldBlockKeyFixed(false, false, false, false, true)).toBe(true);
  });

  test("FIXED: no modals open allows background keys", () => {
    expect(shouldBlockKeyFixed(false, false, false, false, false)).toBe(false);
  });
});
