import { test, expect, describe } from "bun:test";
import { filterCompanies } from "../lib/filterCompanies.js";
import { handleExcludedModalKey } from "../lib/excludedModalKeyboard.js";
import type { ExcludedCompany } from "@aussie-job-seeker/core";

function makeCompany(id: number, name: string): ExcludedCompany {
  return {
    id,
    company_name: name,
    excluded_at: "2024-01-01T00:00:00.000Z",
  };
}

describe("filterCompanies fuzzy filtering", () => {
  const companies = [
    makeCompany(1, "Acme Corp"),
    makeCompany(2, "Globex"),
    makeCompany(3, "Initech"),
    makeCompany(4, "Umbrella Corporation"),
  ];

  test("returns all companies when query is empty", () => {
    const result = filterCompanies(companies, "");
    expect(result).toEqual(companies);
  });

  test("fuzzy matches by company_name", () => {
    const result = filterCompanies(companies, "acm crp");
    expect(result.map((c) => c.id)).toContain(1);
  });

  test("fuzzy matches partial strings", () => {
    const result = filterCompanies(companies, "umb");
    expect(result.map((c) => c.id)).toContain(4);
  });

  test("returns empty array for no match", () => {
    const result = filterCompanies(companies, "xyz123");
    expect(result).toEqual([]);
  });

  test("filters multiple matches", () => {
    const result = filterCompanies(companies, "co");
    const ids = result.map((c) => c.id);
    expect(ids).toContain(1);
    expect(ids).toContain(4);
  });
});

describe("handleExcludedModalKey search mode", () => {
  const companies = [
    makeCompany(1, "Acme Corp"),
    makeCompany(2, "Globex"),
    makeCompany(3, "Initech"),
  ];

  const initialState = {
    query: "",
    isSearchActive: false,
    selectedIndex: 0,
  };

  test("pressing / activates search mode", () => {
    const result = handleExcludedModalKey({ name: "/" }, initialState, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") {
      expect(result.state.isSearchActive).toBe(true);
      expect(result.state.query).toBe("");
    }
  });

  test("typing letters when search is active appends to query", () => {
    let state = { ...initialState, isSearchActive: true };
    let result = handleExcludedModalKey({ name: "a" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") state = result.state;

    result = handleExcludedModalKey({ name: "c" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.query).toBe("ac");
  });

  test("backspace when search is active deletes from query", () => {
    let state = { ...initialState, isSearchActive: true, query: "tes" };
    const result = handleExcludedModalKey({ name: "backspace" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.query).toBe("te");
  });

  test("Ctrl+u when search is active clears query", () => {
    let state = { ...initialState, isSearchActive: true, query: "hello" };
    const result = handleExcludedModalKey({ name: "u", ctrl: true }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") {
      expect(result.state.query).toBe("");
      expect(result.state.isSearchActive).toBe(true);
    }
  });

  test("Esc when search is active deactivates search", () => {
    let state = { ...initialState, isSearchActive: true, query: "q" };
    const result = handleExcludedModalKey({ name: "escape" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.isSearchActive).toBe(false);
  });

  test("j appends to query when search is active", () => {
    let state = { ...initialState, isSearchActive: true };
    const result = handleExcludedModalKey({ name: "j" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") {
      expect(result.state.query).toBe("j");
      expect(result.state.selectedIndex).toBe(0);
    }
  });

  test("j moves down when search is inactive", () => {
    const state = { ...initialState, isSearchActive: false, selectedIndex: 0 };
    const result = handleExcludedModalKey({ name: "j" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.selectedIndex).toBe(1);
  });

  test("k appends to query when search is active", () => {
    let state = { ...initialState, isSearchActive: true };
    const result = handleExcludedModalKey({ name: "k" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") {
      expect(result.state.query).toBe("k");
      expect(result.state.selectedIndex).toBe(0);
    }
  });

  test("k moves up when search is inactive", () => {
    const state = { ...initialState, isSearchActive: false, selectedIndex: 2 };
    const result = handleExcludedModalKey({ name: "k" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.selectedIndex).toBe(1);
  });

  test("enter removes selected company", () => {
    const state = { ...initialState, selectedIndex: 1 };
    const result = handleExcludedModalKey({ name: "return" }, state, companies);
    expect(result.type).toBe("remove");
    if (result.type === "remove") expect(result.id).toBe(2);
  });

  test("enter removes selected company in search mode", () => {
    const state = { ...initialState, isSearchActive: true, selectedIndex: 0 };
    const result = handleExcludedModalKey({ name: "return" }, state, companies);
    expect(result.type).toBe("remove");
    if (result.type === "remove") expect(result.id).toBe(1);
  });

  test("q closes modal when search inactive", () => {
    const result = handleExcludedModalKey({ name: "q" }, initialState, companies);
    expect(result.type).toBe("close");
  });

  test("escape closes modal when search inactive", () => {
    const result = handleExcludedModalKey({ name: "escape" }, initialState, companies);
    expect(result.type).toBe("close");
  });

  test("navigation clamps at bounds", () => {
    const state = { ...initialState, selectedIndex: 2 };
    const result = handleExcludedModalKey({ name: "j" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.selectedIndex).toBe(2);
  });

  test("k clamps at 0", () => {
    const state = { ...initialState, selectedIndex: 0 };
    const result = handleExcludedModalKey({ name: "k" }, state, companies);
    expect(result.type).toBe("state");
    if (result.type === "state") expect(result.state.selectedIndex).toBe(0);
  });
});
