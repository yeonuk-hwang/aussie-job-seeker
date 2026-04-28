import type { JobSeekerCore } from "@aussie-job-seeker/core";

export async function generateCv(
  core: JobSeekerCore,
  jobId: number,
  theme?: string,
): Promise<void> {
  console.log(`Generating CV for job ${jobId}...`);

  const result = await core.cv.generate(jobId, { theme });

  console.log("✓ CV generated successfully!");
  console.log(`  Output directory: ${result.outputDir}`);
  console.log(`  YAML file:        ${result.yamlPath}`);
  console.log(`  PDF file:         ${result.pdfPath}`);
}
