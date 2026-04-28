import { readFileSync } from "fs";
import { parse } from "yaml";

export interface ProfileHeader {
  name: string;
  headline?: string;
  location?: string;
  email?: string;
  phone?: string;
  website?: string;
  social_networks?: Array<{
    network: string;
    username: string;
  }>;
  custom_connections?: Array<{
    placeholder: string;
    url?: string;
    fontawesome_icon: string;
  }>;
}

export interface ParsedProfile {
  header: ProfileHeader;
  body: string;
}

/**
 * Parse a profile markdown file that contains YAML frontmatter.
 * Frontmatter is delimited by `---` at the start and end.
 */
export function parseProfile(filePath: string): ParsedProfile {
  const content = readFileSync(filePath, "utf-8");
  return parseProfileContent(content);
}

export function parseProfileContent(content: string): ParsedProfile {
  const trimmed = content.trim();

  if (!trimmed.startsWith("---")) {
    throw new Error(
      "Profile file must start with YAML frontmatter delimited by ---"
    );
  }

  const endOfFrontmatter = trimmed.indexOf("---", 3);
  if (endOfFrontmatter === -1) {
    throw new Error(
      "Profile file frontmatter is not properly closed with ---"
    );
  }

  const frontmatter = trimmed.slice(3, endOfFrontmatter).trim();
  const body = trimmed.slice(endOfFrontmatter + 3).trim();

  const header = parse(frontmatter) as ProfileHeader;

  if (!header.name) {
    throw new Error("Profile frontmatter must contain a 'name' field");
  }

  return { header, body };
}
