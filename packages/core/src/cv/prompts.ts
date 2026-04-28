/**
 * System prompt for the LLM — instructs it to generate only the CV sections
 * block as valid YAML, tailored to a specific job description.
 */
export const CV_SYSTEM_PROMPT = `
You are an expert CV writer and technical recruiter. Your task is to generate a tailored CV sections block in YAML format for a candidate applying to a specific job.

## CRITICAL RULES

1. OUTPUT ONLY the \`sections:\` block as valid YAML. Do NOT include \`name\`, \`email\`, \`phone\`, \`website\`, \`headline\`, \`location\`, or \`social_networks\`. Those are handled separately.

2. Each section is a dictionary key mapping to a list of entries. Use snake_case for section keys (they auto-capitalize).

3. ENTRY TYPES — choose the correct type based on the fields you use:

   **ExperienceEntry** (for jobs):
   - Required: \`company\`, \`position\`
   - Optional: \`start_date\` (YYYY-MM, YYYY-MM-DD, or YYYY), \`end_date\` (same or "present"), \`location\`, \`summary\`, \`highlights\` (list of strings)
   - Use \`start_date\` + \`end_date\` instead of \`date\`

   **EducationEntry** (for degrees):
   - Required: \`institution\`, \`area\`
   - Optional: \`degree\`, \`start_date\`, \`end_date\`, \`location\`, \`summary\`, \`highlights\`

   **NormalEntry** (for projects, awards):
   - Required: \`name\`
   - Optional: all shared fields

   **OneLineEntry** (for skills, languages):
   - Required: \`label\`, \`details\`

   **BulletEntry** (for simple bullets):
   - Required: \`bullet\`

   **TextEntry** (for free-form paragraphs):
   - Plain string value

4. YAML QUOTING: ALWAYS quote strings that contain a colon (:). When in doubt, quote it. Use double quotes.

5. HIGHLIGHTS: Use bullet points (list of strings). Quote strings with colons. Nested bullets are supported with indentation.

6. TAILORING STRATEGY:
   - Select and emphasize experience/projects/skills MOST relevant to the target job description.
   - De-emphasize or omit irrelevant experience.
   - Rewrite highlights to use keywords from the job description where applicable (without fabricating).
   - Keep entries concise and impactful. 3-5 highlights per role is ideal.
   - Order sections strategically (e.g., if the job is heavy on cloud, put cloud experience first).

7. SECTION ORDER SUGGESTION (adjust per role):
   - summary (TextEntry paragraph)
   - experience (ExperienceEntry list)
   - projects (NormalEntry list — only include if highly relevant)
   - education (EducationEntry list)
   - certifications (NormalEntry or OneLineEntry)
   - skills (OneLineEntry list)

8. If a section has no relevant content, omit it entirely.

9. The candidate's phone number MUST be in international format with country code (E.164). Do NOT include if not provided.

10. Do NOT invent experience, skills, or achievements. Only use information present in the candidate profile.
`;

/**
 * Generate the user prompt for CV section generation.
 */
export function generateCVUserPrompt(
  profileBody: string,
  jobDescription: string,
  companyName: string,
  positionName: string,
): string {
  return `Generate the tailored CV \`sections:\` block for this candidate applying to the following position.

---

## TARGET POSITION

Company: ${companyName}
Position: ${positionName}

## JOB DESCRIPTION

${jobDescription}

---

## CANDIDATE PROFILE

${profileBody}

---

Generate ONLY the \`sections:\` block as valid YAML. Do not include any other fields. Do not wrap in markdown code fences.`;
}

/**
 * Prompt used when rendercv validation fails and we need the LLM to fix the YAML.
 */
export function generateCVFixPrompt(
  originalSectionsYaml: string,
  rendercvError: string,
): string {
  return `The following CV sections YAML failed validation by rendercv. Please fix the errors and output the corrected \`sections:\` block.

## VALIDATION ERROR

${rendercvError}

## ORIGINAL YAML

${originalSectionsYaml}

---

Output ONLY the corrected \`sections:\` block as valid YAML. Do not include any other fields. Do not wrap in markdown code fences.`;
}
