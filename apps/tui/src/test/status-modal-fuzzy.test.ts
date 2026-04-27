import { test, expect, describe } from "bun:test";
import Fuse from "fuse.js";

// Simulate the filtering logic from StatusModal
function filterStatuses(
  statuses: Array<{ name: string; display_name: string }>,
  query: string,
): Array<{ name: string; display_name: string }> {
  if (!query) return statuses;
  const fuse = new Fuse(statuses, {
    keys: ["name", "display_name"],
    threshold: 0.4,
  });
  return fuse.search(query).map((r) => r.item);
}

// Simulate keyboard state machine for search mode
type KeyEvent = { name: string; ctrl?: boolean; meta?: boolean; shift?: boolean };

interface SearchState {
  query: string;
  isSearchActive: boolean;
  isAdding: boolean;
  newName: string;
  selectedIndex: number;
}

const clamp = (idx: number, max: number) => Math.max(0, Math.min(max, idx));

function handleKey(
  state: SearchState,
  key: KeyEvent,
  filteredLength: number = 5,
): SearchState {
  if (state.isAdding) {
    if (key.name === "escape" || (key.ctrl && key.name === "c")) {
      return { ...state, isAdding: false, newName: "" };
    }
    if (key.name === "return") {
      return { ...state, isAdding: false, newName: "" };
    }
    if (key.name === "backspace") {
      return { ...state, newName: state.newName.slice(0, -1) };
    }
    if (key.name.length === 1 && !key.ctrl && !key.meta) {
      return { ...state, newName: state.newName + key.name };
    }
    return state;
  }

  if (key.name === "escape" || (key.ctrl && key.name === "c")) {
    if (state.isSearchActive) {
      return { ...state, isSearchActive: false };
    }
    return state; // would close modal
  }

  if (key.name === "/" && !state.isSearchActive) {
    return { ...state, isSearchActive: true };
  }

  if (state.isSearchActive) {
    if (key.name === "backspace") {
      return { ...state, query: state.query.slice(0, -1) };
    }
    if (key.ctrl && key.name === "u") {
      return { ...state, query: "" };
    }
    if (key.name === "space") {
      return { ...state, query: state.query + " " };
    }
    if (key.name.length === 1 && !key.ctrl && !key.meta) {
      return { ...state, query: state.query + key.name };
    }
    // Navigation in search mode: Ctrl+n/p or arrow keys
    if ((key.ctrl && key.name === "n") || key.name === "down") {
      return { ...state, selectedIndex: clamp(state.selectedIndex + 1, filteredLength) };
    }
    if ((key.ctrl && key.name === "p") || key.name === "up") {
      return { ...state, selectedIndex: clamp(state.selectedIndex - 1, filteredLength) };
    }
  } else {
    if (key.name === "n") {
      return { ...state, isAdding: true, newName: "" };
    }
    // Navigation outside search mode: j/k or arrow keys
    if (key.name === "j" || key.name === "down") {
      return { ...state, selectedIndex: clamp(state.selectedIndex + 1, filteredLength) };
    }
    if (key.name === "k" || key.name === "up") {
      return { ...state, selectedIndex: clamp(state.selectedIndex - 1, filteredLength) };
    }
  }

  return state;
}

describe("StatusModal fuzzy filtering", () => {
  const statuses = [
    { name: "APPLIED", display_name: "Applied" },
    { name: "PHONE_SCREEN", display_name: "Phone Screen" },
    { name: "INTERVIEW_SCHEDULED", display_name: "Interview Scheduled" },
    { name: "OFFER_RECEIVED", display_name: "Offer Received" },
    { name: "REJECTED", display_name: "Rejected" },
  ];

  test("returns all statuses when query is empty", () => {
    const result = filterStatuses(statuses, "");
    expect(result).toEqual(statuses);
  });

  test("fuzzy matches by display_name", () => {
    const result = filterStatuses(statuses, "int sch");
    expect(result.map((s) => s.name)).toContain("INTERVIEW_SCHEDULED");
  });

  test("fuzzy matches by name", () => {
    const result = filterStatuses(statuses, "off rec");
    expect(result.map((s) => s.name)).toContain("OFFER_RECEIVED");
  });

  test("fuzzy matches partial strings out of order", () => {
    const result = filterStatuses(statuses, "phn");
    expect(result.map((s) => s.name)).toContain("PHONE_SCREEN");
  });

  test("returns empty array for no match", () => {
    const result = filterStatuses(statuses, "xyz123");
    expect(result).toEqual([]);
  });

  test("filters multiple matches", () => {
    const result = filterStatuses(statuses, "re");
    const names = result.map((s) => s.name);
    expect(names).toContain("REJECTED");
    expect(names).toContain("OFFER_RECEIVED");
  });
});

describe("StatusModal search mode toggle", () => {
  const initialState: SearchState = {
    query: "",
    isSearchActive: false,
    isAdding: false,
    newName: "",
    selectedIndex: 0,
  };

  test("pressing / activates search mode", () => {
    const state = handleKey(initialState, { name: "/" });
    expect(state.isSearchActive).toBe(true);
    expect(state.query).toBe("");
  });

  test("typing 'n' when search is inactive triggers add mode", () => {
    const state = handleKey(initialState, { name: "n" });
    expect(state.isAdding).toBe(true);
    expect(state.query).toBe("");
  });

  test("typing 'n' when search is active appends to query", () => {
    const activeState = { ...initialState, isSearchActive: true };
    const state = handleKey(activeState, { name: "n" });
    expect(state.isAdding).toBe(false);
    expect(state.query).toBe("n");
  });

  test("typing regular letters when search is inactive does not affect query", () => {
    const state = handleKey(initialState, { name: "i" });
    expect(state.isSearchActive).toBe(false);
    expect(state.query).toBe("");
    expect(state.isAdding).toBe(false);
  });

  test("backspace when search is active deletes from query", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "app" },
      { name: "backspace" },
    );
    expect(state.query).toBe("ap");
  });

  test("backspace when search is inactive does nothing to query", () => {
    const state = handleKey(initialState, { name: "backspace" });
    expect(state.query).toBe("");
    expect(state.isSearchActive).toBe(false);
  });

  test("Ctrl+u when search is active clears query", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "hello" },
      { name: "u", ctrl: true },
    );
    expect(state.query).toBe("");
    expect(state.isSearchActive).toBe(true);
  });

  test("Esc when search is active deactivates search without closing", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "test" },
      { name: "escape" },
    );
    expect(state.isSearchActive).toBe(false);
    expect(state.query).toBe("test"); // query persists
  });

  test("Esc when search is inactive closes modal (no state change)", () => {
    const state = handleKey(initialState, { name: "escape" });
    expect(state.isSearchActive).toBe(false);
  });

  test("search stays active across multiple keypresses", () => {
    let state = handleKey(initialState, { name: "/" });
    state = handleKey(state, { name: "a" });
    state = handleKey(state, { name: "p" });
    state = handleKey(state, { name: "p" });
    expect(state.isSearchActive).toBe(true);
    expect(state.query).toBe("app");
  });

  test("pressing / while search is active appends to query", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "foo" },
      { name: "/" },
    );
    expect(state.query).toBe("foo/");
  });

  test("Ctrl+n moves down when search is active", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, selectedIndex: 0 },
      { name: "n", ctrl: true },
      5,
    );
    expect(state.selectedIndex).toBe(1);
  });

  test("Ctrl+p moves up when search is active", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, selectedIndex: 2 },
      { name: "p", ctrl: true },
      5,
    );
    expect(state.selectedIndex).toBe(1);
  });

  test("j moves down when search is inactive", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: false, selectedIndex: 0 },
      { name: "j" },
      5,
    );
    expect(state.selectedIndex).toBe(1);
  });

  test("k moves up when search is inactive", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: false, selectedIndex: 2 },
      { name: "k" },
      5,
    );
    expect(state.selectedIndex).toBe(1);
  });

  test("j appends to query when search is active", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "" },
      { name: "j" },
      5,
    );
    expect(state.query).toBe("j");
    expect(state.selectedIndex).toBe(0);
  });

  test("k appends to query when search is active", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "te" },
      { name: "k" },
      5,
    );
    expect(state.query).toBe("tek");
    expect(state.selectedIndex).toBe(0);
  });

  test("Ctrl+n clamps at max when search is active", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, selectedIndex: 5 },
      { name: "n", ctrl: true },
      5,
    );
    expect(state.selectedIndex).toBe(5);
  });

  test("k clamps at 0 when search is inactive", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: false, selectedIndex: 0 },
      { name: "k" },
      5,
    );
    expect(state.selectedIndex).toBe(0);
  });

  test("space appends to query when search is active", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: true, query: "hello" },
      { name: "space" },
      5,
    );
    expect(state.query).toBe("hello ");
    expect(state.isSearchActive).toBe(true);
  });

  test("space does not affect query when search is inactive", () => {
    const state = handleKey(
      { ...initialState, isSearchActive: false, query: "" },
      { name: "space" },
      5,
    );
    expect(state.query).toBe("");
    expect(state.isSearchActive).toBe(false);
  });

  test("multi-word query with spaces works in search mode", () => {
    let state = handleKey(initialState, { name: "/" });
    state = handleKey(state, { name: "a" });
    state = handleKey(state, { name: "p" });
    state = handleKey(state, { name: "p" });
    state = handleKey(state, { name: "space" });
    state = handleKey(state, { name: "l" });
    state = handleKey(state, { name: "i" });
    state = handleKey(state, { name: "e" });
    state = handleKey(state, { name: "d" });
    expect(state.query).toBe("app lied");
    expect(state.isSearchActive).toBe(true);
  });
});
