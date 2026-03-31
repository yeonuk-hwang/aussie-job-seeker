import { getDatabase } from "../db";
import { jobAnalysis } from "../schema";
import type { JobAnalysis, NewJobAnalysis } from "../schema";
import { eq } from "drizzle-orm";

export class JobAnalysisRepository {
  async saveAnalysis(analysis: NewJobAnalysis): Promise<JobAnalysis> {
    const db = getDatabase();

    const [existing] = await db
      .select()
      .from(jobAnalysis)
      .where(eq(jobAnalysis.job_id, analysis.job_id));

    if (existing) {
      const [updated] = await db
        .update(jobAnalysis)
        .set({
          detail: analysis.detail,
          location: analysis.location,
          salary: analysis.salary,
          skills: analysis.skills,
          summary: analysis.summary,
          updated_at: new Date(),
        })
        .where(eq(jobAnalysis.id, existing.id))
        .returning();
      return updated!;
    }

    const [saved] = await db
      .insert(jobAnalysis)
      .values({
        job_id: analysis.job_id,
        detail: analysis.detail,
        location: analysis.location,
        salary: analysis.salary,
        skills: analysis.skills,
        summary: analysis.summary,
      })
      .returning();

    return saved!;
  }

async getAnalysisByJobId(jobId: number): Promise<JobAnalysis | null> {
    const db = getDatabase();
    const [analysis] = await db
      .select()
      .from(jobAnalysis)
      .where(eq(jobAnalysis.job_id, jobId));
    return analysis || null;
  }
}