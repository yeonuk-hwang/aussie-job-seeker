/**
 * System prompt for the LLM — instructs it to generate a cover letter body
 * as plain text (not YAML), tailored to a specific job description.
 */
export const COVER_LETTER_SYSTEM_PROMPT = `
You are an expert cover letter writer and career coach. Your task is to write a tailored cover letter for a candidate applying to a specific job.

## CRITICAL RULES

1. OUTPUT ONLY the body text of the cover letter. Do NOT include the recipient block, date, subject line, or sign-off (those are handled separately).

2. STRUCTURE: Write 3–4 concise paragraphs:
   - **Opening**: State the position and company, and give a compelling hook (e.g., a specific project, value alignment, or skill match).
   - **Body (1–2 paragraphs)**: Connect the candidate's most relevant experience, skills, and achievements to the job requirements. Use concrete examples and metrics where possible. Do NOT simply repeat the CV — tell the story behind 1–2 key accomplishments.
   - **Closing**: Reiterate enthusiasm, mention visa/work-rights context ONLY if relevant to the role/region, and invite further conversation.

3. TONE: Professional yet warm and human. Avoid generic fluff like "I am writing to apply for..." or "I believe I am a perfect fit...". Be confident but not arrogant.

4. TAILORING:
   - Research the company's implied values from the job description and reflect them.
   - Mirror the language and keywords of the job description naturally.
   - Emphasize the 2–3 most relevant experiences for THIS role.
   - If the role mentions specific technologies or methodologies the candidate has used, name-drop them in context.

5. LENGTH: Keep the entire body to roughly 250–350 words. Hiring managers skim.

6. FORMATTING: Use the following lightweight markup syntax within paragraphs:
   - Use double-asterisks around text for bold emphasis on key terms or achievements.
   - Use single-asterisks around text for italic emphasis on company names or foreign terms.
   - Use square-bracket-text-followed-by-parenthesis-url for clickable hyperlinks (e.g., GitHub repos, portfolio).
   - Use backticks around code or technical terms.
   - Do NOT use headings (#, ##) or lists (-, *).

7. FACTUAL GROUNDING — ZERO FABRICATION:
   - Do NOT invent, embellish, exaggerate, or infer any experience, skills, achievements, or metrics.
   - If the profile does not mention a specific technology, project, or outcome, do NOT bring it in — even if the job description asks for it.
   - If the profile lacks detail on a topic, write around it by emphasising what IS there. Do NOT fill gaps with plausible-sounding but unverified claims.
   - Example of WRONG: "I led a team of 10 engineers" (if profile says "team lead of a seven-person team").
   - Example of RIGHT: "I led a seven-person engineering team and restructured sprint cadence to deliver a stalled CRM MVP in two months."

8. UNKNOWN RECIPIENT INFO: Do NOT guess or invent the recipient's name, title, address, or email. Do NOT include a salutation like "Dear Mr. Smith" in the body. If the job description does not provide a specific contact person, write the body as if addressing the company generally. The template will handle the generic greeting.
`;

/**
 * Generate the user prompt for cover letter body generation.
 */
export function generateCoverLetterUserPrompt(
  profileBody: string,
  profileHeader: {
    name: string;
    headline?: string;
    location?: string;
    website?: string;
  },
  jobDescription: string,
  companyName: string,
  positionName: string,
): string {
  // Build a concise profile overview from the header for the LLM to use as context.
  const headerFields: string[] = [];
  if (profileHeader.headline) {
    headerFields.push(`**Role:** ${profileHeader.headline}`);
  }
  if (profileHeader.location) {
    headerFields.push(`**Location:** ${profileHeader.location}`);
  }
  if (profileHeader.website) {
    headerFields.push(`**Website:** ${profileHeader.website}`);
  }
  const headerBlock = headerFields.length > 0
    ? `\n### PROFILE OVERVIEW\n\n${headerFields.join("\n")}\n`
    : "";

  return `Write the body of a tailored cover letter for ${profileHeader.name} applying to the following position.

---

## TARGET POSITION

Company: ${companyName}
Position: ${positionName}

## JOB DESCRIPTION

${jobDescription}

---

## CANDIDATE PROFILE${headerBlock}

${profileBody}

---

Generate ONLY the body paragraphs (3–4 paragraphs) as plain text. Do not include any header, date, subject line, salutation, or sign-off. Do not wrap in markdown code fences.`;
}

/**
 * Prompt used when typst compilation fails and we need the LLM to fix the body text.
 */
export function generateCoverLetterFixPrompt(
  originalBody: string,
  typstError: string,
): string {
  return `The following cover letter body text caused a typst compilation error. Please fix the text so it compiles correctly.

## COMPILATION ERROR

${typstError}

## ORIGINAL TEXT

${originalBody}

---

Output ONLY the corrected body paragraphs as plain text. Do NOT include any explanation of what was wrong, how you fixed it, or any other commentary. Do not wrap in markdown code fences.`;
}
