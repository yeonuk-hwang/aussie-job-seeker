import { test, expect, describe, mock } from "bun:test";
import { executeExcludeCompany } from "../lib/excludeCompanyLogic.js";

describe("executeExcludeCompany", () => {
  test("calls all success callbacks in order", async () => {
    const addExcluded = mock(() => Promise.resolve());
    const refresh = mock(() => Promise.resolve());
    const onNotification = mock(() => {});
    const onExcludeCompany = mock(() => {});
    const setSelectedIndex = mock((fn: (i: number) => number) => {
      fn(0);
    });

    await executeExcludeCompany({
      companyName: "TestCorp",
      addExcluded,
      refresh,
      clampIndex: (i) => Math.max(0, Math.min(2, i)),
      setSelectedIndex,
      onNotification,
      onExcludeCompany,
    });

    expect(addExcluded).toHaveBeenCalledTimes(1);
    expect(addExcluded).toHaveBeenCalledWith("TestCorp");
    expect(onNotification).toHaveBeenCalledWith("Excluded TestCorp");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(onExcludeCompany).toHaveBeenCalledTimes(1);
  });

  test("does not call onExcludeCompany when add fails", async () => {
    const addExcluded = mock(() => Promise.reject(new Error("DB error")));
    const refresh = mock(() => Promise.resolve());
    const onNotification = mock(() => {});
    const onExcludeCompany = mock(() => {});
    const setSelectedIndex = mock(() => {});

    await executeExcludeCompany({
      companyName: "FailCorp",
      addExcluded,
      refresh,
      clampIndex: (i) => i,
      setSelectedIndex,
      onNotification,
      onExcludeCompany,
    });

    expect(addExcluded).toHaveBeenCalledTimes(1);
    expect(onNotification).toHaveBeenCalledWith("Failed: Error: DB error");
    expect(refresh).toHaveBeenCalledTimes(0);
    expect(onExcludeCompany).toHaveBeenCalledTimes(0);
    expect(setSelectedIndex).toHaveBeenCalledTimes(0);
  });

  test("passes clamped index to setSelectedIndex", async () => {
    let receivedIndex = -1;
    const setSelectedIndex = mock((fn: (i: number) => number) => {
      receivedIndex = fn(5);
    });

    await executeExcludeCompany({
      companyName: "TestCorp",
      addExcluded: () => Promise.resolve(),
      refresh: () => Promise.resolve(),
      clampIndex: (i) => Math.min(i, 3),
      setSelectedIndex,
      onNotification: () => {},
    });

    expect(setSelectedIndex).toHaveBeenCalledTimes(1);
    expect(receivedIndex).toBe(3);
  });
});
