import { parse, stringify } from "yaml";
import type { ProfileHeader } from "./profile-loader";

export interface MergeCVInput {
  header: ProfileHeader;
  sectionsYaml: string;
  designYaml: string;
}

/**
 * Merge the candidate header (from profile frontmatter), LLM-generated sections,
 * and the base design template into a single RenderCV YAML document.
 */
export function mergeCV(input: MergeCVInput): string {
  const { header, sectionsYaml, designYaml } = input;

  // Parse the LLM-generated sections YAML
  let sections: Record<string, unknown>;
  try {
    const parsed = parse(sectionsYaml);
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Sections YAML did not parse to an object");
    }
    // The LLM may output "sections:" as the top key, or just the content
    if ("sections" in parsed) {
      sections = parsed.sections as Record<string, unknown>;
    } else {
      sections = parsed as Record<string, unknown>;
    }
  } catch (error) {
    throw new Error(
      `Failed to parse LLM-generated sections YAML: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  // Parse the design YAML
  let design: Record<string, unknown>;
  try {
    const parsed = parse(designYaml);
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Design YAML did not parse to an object");
    }
    if ("design" in parsed) {
      design = parsed as Record<string, unknown>;
    } else {
      design = { design: parsed };
    }
  } catch (error) {
    throw new Error(
      `Failed to parse design YAML: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  // RenderCV expects TextEntry sections to be wrapped in a list.
  // Auto-wrap any string-valued section into a single-element array.
  for (const [key, value] of Object.entries(sections)) {
    if (typeof value === "string") {
      sections[key] = [value];
    }
  }

  // Build the cv block
  const cvBlock: Record<string, unknown> = {
    name: header.name,
    ...(header.headline ? { headline: header.headline } : {}),
    ...(header.location ? { location: header.location } : {}),
    ...(header.email ? { email: header.email } : {}),
    ...(header.phone ? { phone: header.phone } : {}),
    ...(header.website ? { website: header.website } : {}),
    ...(header.social_networks && header.social_networks.length > 0
      ? { social_networks: header.social_networks }
      : {}),
    ...(header.custom_connections && header.custom_connections.length > 0
      ? { custom_connections: header.custom_connections }
      : {}),
    sections,
  };

  const fullDoc = {
    cv: cvBlock,
    ...design,
  };

  return stringify(fullDoc, {
    indent: 2,
    lineWidth: 0, // Don't wrap long lines
  });
}
