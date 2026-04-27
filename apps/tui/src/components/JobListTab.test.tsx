import { test, expect, afterEach, mock } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { useRef, useEffect } from "react";
import { JobListTab, type JobListTabHandle } from "../components/JobListTab.js";
import { CoreContext } from "../context/CoreContext.js";

let testSetup: Awaited<ReturnType<typeof testRender>>;
let excludeFn: (() => Promise<void>) | null = null;
let getSelectedFn: (() => any) | null = null;

afterEach(() => {
  if (testSetup) {
    testSetup.renderer.destroy();
  }
  excludeFn = null;
  getSelectedFn = null;
});

function TestWrapper({
  core,
  onExcludeCompany,
}: {
  core: any;
  onExcludeCompany: () => void;
}) {
  const ref = useRef<JobListTabHandle>(null);
  useEffect(() => {
    excludeFn = () => ref.current?.excludeCompany() ?? Promise.resolve();
    getSelectedFn = () => ref.current?.getSelectedJob() ?? null;
  }, []);
  return (
    <CoreContext.Provider value={core}>
      <JobListTab
        ref={ref}
        showPreview={false}
        searchQuery=""
        onNotification={() => {}}
        onExcludeCompany={onExcludeCompany}
      />
    </CoreContext.Provider>
  );
}

test("calls onExcludeCompany after successful exclude", async () => {
  const onExcludeCompany = mock(() => {});

  const mockJob = {
    id: 1,
    company_name: "TestCorp",
    position: "Engineer",
    url: "http://example.com",
    platform: "test",
    location_city: null,
    work_type: null,
    work_model: null,
    tech_stack: null,
    posted_at: null,
    created_at: "2024-01-01T00:00:00.000Z",
  };

  mock.module("../hooks/useJobList.js", () => ({
    useJobList: () => ({
      jobs: [mockJob],
      loading: false,
      error: null,
      refresh: async () => {},
    }),
  }));

  const mockCore = {
    jobs: {
      listPassedFilter: async () => [mockJob],
    },
    excludedCompanies: {
      add: async () => {},
    },
    jobApplications: {
      listAppliedJobs: async () => [],
      getCurrentStatus: async () => null,
    },
  };

  testSetup = await testRender(
    <TestWrapper core={mockCore} onExcludeCompany={onExcludeCompany} />,
    { width: 80, height: 24 },
  );

  await testSetup.renderOnce();

  expect(getSelectedFn).not.toBeNull();
  const job = getSelectedFn!();
  expect(job).not.toBeNull();

  expect(excludeFn).not.toBeNull();
  await excludeFn!();

  expect(onExcludeCompany).toHaveBeenCalledTimes(1);
});

test("does not call onExcludeCompany when add fails", async () => {
  const onExcludeCompany = mock(() => {});

  const mockJob = {
    id: 1,
    company_name: "FailCorp",
    position: "Engineer",
    url: "http://example.com",
    platform: "test",
    location_city: null,
    work_type: null,
    work_model: null,
    tech_stack: null,
    posted_at: null,
    created_at: "2024-01-01T00:00:00.000Z",
  };

  mock.module("../hooks/useJobList.js", () => ({
    useJobList: () => ({
      jobs: [mockJob],
      loading: false,
      error: null,
      refresh: async () => {},
    }),
  }));

  const mockCore = {
    jobs: {
      listPassedFilter: async () => [mockJob],
    },
    excludedCompanies: {
      add: async () => {
        throw new Error("DB error");
      },
    },
    jobApplications: {
      listAppliedJobs: async () => [],
      getCurrentStatus: async () => null,
    },
  };

  testSetup = await testRender(
    <TestWrapper core={mockCore} onExcludeCompany={onExcludeCompany} />,
    { width: 80, height: 24 },
  );

  await testSetup.renderOnce();

  expect(getSelectedFn).not.toBeNull();
  const job = getSelectedFn!();
  expect(job).not.toBeNull();

  expect(excludeFn).not.toBeNull();
  await excludeFn!();

  expect(onExcludeCompany).toHaveBeenCalledTimes(0);
});
