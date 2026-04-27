import { test, expect, describe } from "bun:test";

// Pure windowing logic extracted from StatusModal (before fix)
function windowItemsBuggy(
  filteredLength: number,
  totalHeight: number,
  selectedIndex: number,
): number {
  const headerLines = 3; // BUG: underestimated header rows
  const listAreaHeight = Math.max(3, totalHeight - headerLines - 1);
  const totalItems = 1 + filteredLength;

  let scrollOffset = 0;
  if (selectedIndex < scrollOffset) scrollOffset = selectedIndex;
  if (selectedIndex >= scrollOffset + listAreaHeight) {
    scrollOffset = Math.max(0, selectedIndex - listAreaHeight + 1);
  }

  // BUG: when scrollOffset > 0, statusEnd overshoots by 1
  const visibleCount =
    scrollOffset === 0
      ? Math.min(totalItems, listAreaHeight)
      : Math.min(filteredLength, scrollOffset + listAreaHeight) - Math.max(0, scrollOffset - 1);

  return visibleCount;
}

function windowItemsFixed(
  filteredLength: number,
  totalHeight: number,
  selectedIndex: number,
): number {
  const listAreaHeight = Math.max(3, totalHeight - 5); // title(1) + query+margin(2) + border(2)
  const totalItems = 1 + filteredLength;

  let scrollOffset = 0;
  if (selectedIndex < scrollOffset) scrollOffset = selectedIndex;
  if (selectedIndex >= scrollOffset + listAreaHeight) {
    scrollOffset = Math.min(
      Math.max(0, totalItems - listAreaHeight),
      selectedIndex - listAreaHeight + 1,
    );
  }

  return Math.min(totalItems - scrollOffset, listAreaHeight);
}

describe("StatusModal windowing overflow bug", () => {
  test("BUG: with 50 items, visible count exceeds list area height", () => {
    const visible = windowItemsBuggy(50, 20, 16);
    // Modal fits ~15 list rows, but buggy logic returns 17
    expect(visible).toBe(17); // BUG
  });

  test("FIXED: with 50 items, visible count never exceeds list area", () => {
    for (let selected = 0; selected <= 50; selected++) {
      const visible = windowItemsFixed(50, 20, selected);
      expect(visible).toBeLessThanOrEqual(15);
    }
  });

  test("FIXED: with 5 items, visible count fits in list area", () => {
    const visible = windowItemsFixed(5, 10, 2);
    expect(visible).toBe(5); // listAreaHeight=5, so 5 visible (out of 6 total)
  });
});
