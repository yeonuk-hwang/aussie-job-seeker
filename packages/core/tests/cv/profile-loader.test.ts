import { describe, it, expect } from "bun:test";
import { parseProfileContent } from "../../src/cv/profile-loader.js";

describe("profile-loader", () => {
  it("parses frontmatter and body from markdown", () => {
    const markdown = `---
name: Charlie Hwang
headline: Software Engineer
location: Adelaide, Australia
email: charlie@example.com
phone: "+61-400-000-000"
website: https://example.com
social_networks:
  - network: LinkedIn
    username: charlie
---

# Candidate Profile

Some body content here.
`;
    const result = parseProfileContent(markdown);

    expect(result.header.name).toBe("Charlie Hwang");
    expect(result.header.headline).toBe("Software Engineer");
    expect(result.header.location).toBe("Adelaide, Australia");
    expect(result.header.email).toBe("charlie@example.com");
    expect(result.header.phone).toBe("+61-400-000-000");
    expect(result.header.website).toBe("https://example.com");
    expect(result.header.social_networks).toHaveLength(1);
    expect(result.header.social_networks?.[0].network).toBe("LinkedIn");
    expect(result.header.social_networks?.[0].username).toBe("charlie");
    expect(result.body).toContain("# Candidate Profile");
    expect(result.body).toContain("Some body content here.");
  });

  it("throws when frontmatter is missing", () => {
    expect(() => parseProfileContent("No frontmatter here")).toThrow(
      "Profile file must start with YAML frontmatter"
    );
  });

  it("throws when frontmatter is not closed", () => {
    expect(() => parseProfileContent("---\nname: Test\n")).toThrow(
      "frontmatter is not properly closed"
    );
  });

  it("throws when name is missing in frontmatter", () => {
    expect(() =>
      parseProfileContent("---\nemail: test@example.com\n---\n\nBody")
    ).toThrow("name");
  });

  it("reads the fixture file correctly", () => {
    const result = parseProfileContent(
      require("fs").readFileSync(
        import.meta.dir + "/../fixtures/profile.md",
        "utf-8"
      )
    );
    expect(result.header.name).toBe("Test Candidate");
    expect(result.body).toContain("TestCorp");
  });
});
