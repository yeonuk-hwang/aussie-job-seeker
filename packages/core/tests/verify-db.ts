import { getDatabase } from "../src/db";
import { jobs } from "../src/schema";
import { desc } from "drizzle-orm";

async function verifyDatabase() {
  console.log("🔍 Verifying database contents...\n");

  const db = getDatabase();

  // Get all jobs with their analysis
  const allJobs = await db
    .select()
    .from(jobs)
    .orderBy(desc(jobs.created_at));

  console.log(`📊 Total jobs in database: ${allJobs.length}\n`);

  if (allJobs.length === 0) {
    console.log("⚠️  No jobs found in database. Run the scraper first!");
    return;
  }

  // Display summary table
  const summaryTable = allJobs.map((job) => ({
    ID: job.id,
    Platform: job.platform,
    Posting_ID: job.posting_id.substring(0, 20) + "...",
    Company: job.company_name?.substring(0, 25) || "N/A",
    Position: job.position?.substring(0, 30) || "N/A",
    City: job.location_city || "N/A",
    Work_Type: job.work_type || "N/A",
    Work_Model: job.work_model || "N/A",
    Posted_At: job.posted_at || "N/A",
    Filtered: job.is_filtered ? "✗ YES" : "✓ NO",
    Filter_Category: job.filter_category || "N/A",
    Analyzed: job.analyzed_at ? "✓" : "✗",
  }));

  console.log("📋 Job Summary:");
  console.table(summaryTable);

  // Show detailed view for filtered jobs
  const filteredJobs = allJobs.filter((j) => j.is_filtered);
  if (filteredJobs.length > 0) {
    console.log(`\n🚫 Filtered Jobs (${filteredJobs.length}):`);
    const filteredTable = filteredJobs.map((job) => ({
      ID: job.id,
      Company: job.company_name,
      Position: job.position,
      Filter_Category: job.filter_category,
      Filter_Reason: job.filter_explanation?.substring(0, 80) + "...",
    }));
    console.table(filteredTable);
  }

  // Show tech stack for non-filtered jobs
  const nonFilteredJobs = allJobs.filter((j) => !j.is_filtered);
  if (nonFilteredJobs.length > 0) {
    console.log(`\n✅ Non-Filtered Jobs (${nonFilteredJobs.length}):`);
    const techStackTable = nonFilteredJobs.map((job) => ({
      ID: job.id,
      Company: job.company_name,
      Position: job.position?.substring(0, 40),
      Tech_Stack: job.tech_stack
        ? JSON.parse(job.tech_stack).slice(0, 5).join(", ")
        : "N/A",
    }));
    console.table(techStackTable);
  }

  // Show detailed info for last job
  console.log("\n📄 Detailed view of most recent job:");
  const lastJob = allJobs[0];
  if (lastJob) {
    console.log({
      ID: lastJob.id,
      Posting_ID: lastJob.posting_id,
      Platform: lastJob.platform,
      Company: lastJob.company_name,
      Position: lastJob.position,
      URL: lastJob.url,
      Company_Summary: lastJob.company_summary?.substring(0, 100) + "...",
      Position_Summary: lastJob.position_summary?.substring(0, 100) + "...",
      Requirements: lastJob.requirements_summary?.substring(0, 100) + "...",
      Tech_Stack: lastJob.tech_stack
        ? JSON.parse(lastJob.tech_stack).join(", ")
        : "N/A",
      Location: `${lastJob.location_suburb || "N/A"}, ${lastJob.location_city || "N/A"}`,
      Work_Type: lastJob.work_type,
      Work_Model: lastJob.work_model,
      Posted_At: lastJob.posted_at,
      Is_Filtered: lastJob.is_filtered,
      Filter_Category: lastJob.filter_category,
      Filter_Explanation: lastJob.filter_explanation,
      Analyzed_At: lastJob.analyzed_at,
      Created_At: lastJob.created_at,
    });
  }

  // Verification check
  console.log("\n✅ Verification Results:");
  const allAnalyzed = allJobs.every((j) => j.analyzed_at !== null);
  const allHaveTechStack = allJobs.every(
    (j) => j.tech_stack !== null && j.tech_stack !== ""
  );
  const allHaveLocation = allJobs.every(
    (j) => j.location_city !== null && j.location_city !== ""
  );
  const allHaveWorkType = allJobs.every((j) => j.work_type !== null);

  console.log(`  - All jobs analyzed: ${allAnalyzed ? "✓ PASS" : "✗ FAIL"}`);
  console.log(`  - All jobs have tech_stack: ${allHaveTechStack ? "✓ PASS" : "✗ FAIL"}`);
  console.log(`  - All jobs have location: ${allHaveLocation ? "✓ PASS" : "✗ FAIL"}`);
  console.log(`  - All jobs have work_type: ${allHaveWorkType ? "✓ PASS" : "✗ FAIL"}`);

  if (allAnalyzed && allHaveTechStack && allHaveLocation && allHaveWorkType) {
    console.log("\n🎉 All verification checks PASSED!");
  } else {
    console.log("\n⚠️  Some verification checks failed.");
  }
}

verifyDatabase().catch((error) => {
  console.error("❌ Verification failed:", error);
  process.exit(1);
});
