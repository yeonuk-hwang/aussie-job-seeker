import { test, expect, describe } from "bun:test";

// Simulate the buggy logic from StatusModal (before fix)
// Reset option occupies index 0 visually, but filtered[] does NOT include it.
function getSelectedStatusBuggy(
  selectedIndex: number,
  filtered: Array<{ name: string }>,
): string | null | undefined {
  if (selectedIndex === 0) return null; // Reset
  return filtered[selectedIndex]?.name; // BUG: off-by-one because filtered doesn't contain Reset
}

// Fixed logic
function getSelectedStatusFixed(
  selectedIndex: number,
  filtered: Array<{ name: string }>,
): string | null | undefined {
  if (selectedIndex === 0) return null; // Reset
  return filtered[selectedIndex - 1]?.name;
}

describe("StatusModal selection logic bug", () => {
  const filtered = [
    { name: "APPLIED" },
    { name: "PHONE_SCREEN" },
    { name: "INTERVIEW_SCHEDULED" },
  ];

  test("BUG: user selects APPLIED (visual index 1) but PHONE_SCREEN is returned", () => {
    // Visual index 1 = first real status (APPLIED)
    // Buggy code uses filtered[1] instead of filtered[0]
    const result = getSelectedStatusBuggy(1, filtered);
    expect(result).toBe("PHONE_SCREEN"); // BUG
  });

  test("BUG: user selects PHONE_SCREEN (visual index 2) but INTERVIEW_SCHEDULED is returned", () => {
    const result = getSelectedStatusBuggy(2, filtered);
    expect(result).toBe("INTERVIEW_SCHEDULED"); // BUG
  });

  test("FIXED: selecting APPLIED (visual index 1) returns APPLIED", () => {
    const result = getSelectedStatusFixed(1, filtered);
    expect(result).toBe("APPLIED");
  });

  test("FIXED: selecting PHONE_SCREEN (visual index 2) returns PHONE_SCREEN", () => {
    const result = getSelectedStatusFixed(2, filtered);
    expect(result).toBe("PHONE_SCREEN");
  });

  test("FIXED: selecting INTERVIEW_SCHEDULED (visual index 3) returns INTERVIEW_SCHEDULED", () => {
    const result = getSelectedStatusFixed(3, filtered);
    expect(result).toBe("INTERVIEW_SCHEDULED");
  });

  test("FIXED: selecting Reset (visual index 0) returns null", () => {
    const result = getSelectedStatusFixed(0, filtered);
    expect(result).toBeNull();
  });
});
