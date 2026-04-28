import { test, expect, afterEach } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { ExcludedCompaniesModal } from "../components/ExcludedCompaniesModal.js";
import type { ExcludedCompany } from "@aussie-job-seeker/core";

let testSetup: Awaited<ReturnType<typeof testRender>>;

afterEach(() => {
  if (testSetup) {
    testSetup.renderer.destroy();
  }
});

test("renders excluded companies list", async () => {
  const companies: ExcludedCompany[] = [
    { id: 1, company_name: "Acme Corp", excluded_at: "2024-01-15T00:00:00.000Z" },
    { id: 2, company_name: "Globex", excluded_at: "2024-02-20T00:00:00.000Z" },
  ];

  testSetup = await testRender(
    <ExcludedCompaniesModal companies={companies} onRemove={() => {}} onClose={() => {}} />,
    { width: 80, height: 24 },
  );

  await testSetup.renderOnce();
  await testSetup.renderOnce();
  const frame = testSetup.captureCharFrame();

  expect(frame).toContain("Excluded Companies");
  expect(frame).toContain("Acme Corp");
  expect(frame).toContain("Globex");
});

test("renders empty state", async () => {
  testSetup = await testRender(
    <ExcludedCompaniesModal companies={[]} onRemove={() => {}} onClose={() => {}} />,
    { width: 80, height: 24 },
  );

  await testSetup.renderOnce();
  await testSetup.renderOnce();
  const frame = testSetup.captureCharFrame();

  expect(frame).toContain("No excluded companies");
});

test("shows search hint when not in search mode", async () => {
  const companies: ExcludedCompany[] = [
    { id: 1, company_name: "Acme Corp", excluded_at: "2024-01-15T00:00:00.000Z" },
  ];

  testSetup = await testRender(
    <ExcludedCompaniesModal companies={companies} onRemove={() => {}} onClose={() => {}} />,
    { width: 80, height: 24 },
  );

  await testSetup.renderOnce();
  await testSetup.renderOnce();
  const frame = testSetup.captureCharFrame();

  expect(frame).toContain("/:search");
});
