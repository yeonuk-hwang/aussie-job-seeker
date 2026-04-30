import type { drizzle } from "drizzle-orm/bun-sqlite";
import { generatedDocs } from "../schema";
import type { GeneratedDoc, NewGeneratedDoc } from "../schema";
import { eq, desc } from "drizzle-orm";

export interface GeneratedDocRepository {
  add(doc: Omit<NewGeneratedDoc, "id" | "updated_at">): Promise<GeneratedDoc>;
  updateStatus(id: number, status: string, errorMessage?: string | null): Promise<void>;
  updatePaths(
    id: number,
    cvPdfPath: string,
    cvYamlPath: string,
    coverLetterPdfPath: string,
    coverLetterTypPath: string,
  ): Promise<void>;
  getByJobId(jobId: number): Promise<GeneratedDoc | null>;
  getAll(): Promise<GeneratedDoc[]>;
  deleteById(id: number): Promise<void>;
  deleteByJobId(jobId: number): Promise<void>;
  deleteAll(): Promise<void>;
}

export class SQLiteGeneratedDocRepository implements GeneratedDocRepository {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async add(doc: Omit<NewGeneratedDoc, "id" | "updated_at">): Promise<GeneratedDoc> {
    const [saved] = await this.db
      .insert(generatedDocs)
      .values(doc)
      .returning();
    return saved!;
  }

  async updateStatus(id: number, status: string, errorMessage?: string | null): Promise<void> {
    await this.db
      .update(generatedDocs)
      .set({
        status: status as any,
        error_message: errorMessage ?? null,
        updated_at: new Date(),
      })
      .where(eq(generatedDocs.id, id));
  }

  async updatePaths(
    id: number,
    cvPdfPath: string,
    cvYamlPath: string,
    coverLetterPdfPath: string,
    coverLetterTypPath: string,
  ): Promise<void> {
    await this.db
      .update(generatedDocs)
      .set({
        cv_pdf_path: cvPdfPath,
        cv_yaml_path: cvYamlPath,
        cover_letter_pdf_path: coverLetterPdfPath,
        cover_letter_typ_path: coverLetterTypPath,
        updated_at: new Date(),
      })
      .where(eq(generatedDocs.id, id));
  }

  async getByJobId(jobId: number): Promise<GeneratedDoc | null> {
    const [result] = await this.db
      .select()
      .from(generatedDocs)
      .where(eq(generatedDocs.job_id, jobId))
      .orderBy(desc(generatedDocs.generated_at))
      .limit(1);
    return result || null;
  }

  async getAll(): Promise<GeneratedDoc[]> {
    return await this.db
      .select()
      .from(generatedDocs)
      .orderBy(desc(generatedDocs.generated_at));
  }

  async deleteById(id: number): Promise<void> {
    await this.db
      .delete(generatedDocs)
      .where(eq(generatedDocs.id, id));
  }

  async deleteByJobId(jobId: number): Promise<void> {
    await this.db
      .delete(generatedDocs)
      .where(eq(generatedDocs.job_id, jobId));
  }

  async deleteAll(): Promise<void> {
    await this.db.delete(generatedDocs);
  }
}
