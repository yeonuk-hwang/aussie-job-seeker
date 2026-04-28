import { describe, it, expect } from "bun:test";
import { mergeCV } from "../../src/cv/merge-cv.js";
import type { ProfileHeader } from "../../src/cv/profile-loader.js";
import { readFileSync } from "fs";

describe("merge-cv", () => {
  const sampleHeader: ProfileHeader = {
    name: "Charlie Hwang",
    headline: "Software Engineer",
    location: "Adelaide, Australia",
    email: "charlie@example.com",
    phone: "+61-400-000-000",
    website: "https://example.com",
    social_networks: [{ network: "LinkedIn", username: "charlie" }],
  };

  const sampleDesign = readFileSync(
    import.meta.dir + "/../../src/cv/designs/engineeringclassic.yaml",
    "utf-8"
  );

  it("merges header, sections, and design into valid YAML", () => {
    const sectionsYaml = `
sections:
  summary:
    - "Experienced engineer"
  experience:
    - company: "TestCorp"
      position: "Engineer"
      start_date: 2022-01
      highlights:
        - "Built things"
`;

    const result = mergeCV({
      header: sampleHeader,
      sectionsYaml,
      designYaml: sampleDesign,
    });

    expect(result).toContain("name: Charlie Hwang");
    expect(result).toContain("headline: Software Engineer");
    expect(result).toContain("email: charlie@example.com");
    expect(result).toContain("phone: +61-400-000-000");
    expect(result).toContain("website: https://example.com");
    expect(result).toContain("social_networks:");
    expect(result).toContain("network: LinkedIn");
    expect(result).toContain("username: charlie");
    expect(result).toContain("design:");
    expect(result).toContain("theme: engineeringclassic");
    expect(result).toContain("company: TestCorp");
    expect(result).toContain("Built things");
  });

  it("handles sections without the top-level 'sections' key", () => {
    const sectionsYaml = `
summary:
  - "Experienced engineer"
experience:
  - company: "TestCorp"
    position: "Engineer"
`;

    const result = mergeCV({
      header: { name: "Test" },
      sectionsYaml,
      designYaml: sampleDesign,
    });

    expect(result).toContain("name: Test");
    expect(result).toContain("summary:");
    expect(result).toContain("experience:");
  });

  it("omits optional header fields when not provided", () => {
    const result = mergeCV({
      header: { name: "Minimal" },
      sectionsYaml: "summary:\n  - 'Short'",
      designYaml: sampleDesign,
    });

    expect(result).toContain("name: Minimal");
    // Check that cv block does not contain the omitted fields
    // (design template contains "headline" in font_family, so we check cv block only)
    const cvBlockMatch = result.match(/cv:\n([\s\S]*?)\ndesign:/);
    expect(cvBlockMatch).toBeTruthy();
    const cvBlock = cvBlockMatch![1];
    expect(cvBlock).not.toContain("headline:");
    expect(cvBlock).not.toContain("email:");
    expect(cvBlock).not.toContain("phone:");
  });

  it("throws on invalid sections YAML", () => {
    expect(() =>
      mergeCV({
        header: { name: "Test" },
        sectionsYaml: "not yaml [{",
        designYaml: sampleDesign,
      })
    ).toThrow("Failed to parse");
  });
});
