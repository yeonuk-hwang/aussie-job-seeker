import type { drizzle } from "drizzle-orm/bun-sqlite";
import { searchUrls, jobSearchUrls, scrapingProgress } from "../schema";
import type { SearchUrl, NewSearchUrl, Progress, NewProgress } from "../schema";
import { eq, and } from "drizzle-orm";

export interface SearchUrlRepository {
  saveSearchUrl(searchUrl: NewSearchUrl): Promise<SearchUrl>;
  getSearchUrlByUrl(url: string): Promise<SearchUrl | null>;
  getAllSearchUrls(): Promise<SearchUrl[]>;
  getEnabledSearchUrls(): Promise<SearchUrl[]>;
  toggleSearchUrl(id: number, enabled: boolean): Promise<SearchUrl | null>;
  getSearchUrlById(id: number): Promise<SearchUrl | null>;
  deleteSearchUrl(id: number): Promise<boolean>;
  getProgressBySearchUrlId(searchUrlId: number): Promise<Progress | null>;
  saveProgress(progress: NewProgress): Promise<void>;
}

export class SQLiteSearchUrlRepository implements SearchUrlRepository {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async saveSearchUrl(searchUrl: NewSearchUrl): Promise<SearchUrl> {
    const [existing] = await this.db
      .select()
      .from(searchUrls)
      .where(eq(searchUrls.url, searchUrl.url));

    if (existing) {
      return existing;
    }

    const [saved] = await this.db
      .insert(searchUrls)
      .values({
        url: searchUrl.url,
        title: searchUrl.title,
        platform: searchUrl.platform,
        enabled: searchUrl.enabled ?? true,
      })
      .returning();

    return saved!;
  }

  async getSearchUrlByUrl(url: string): Promise<SearchUrl | null> {
    const [result] = await this.db
      .select()
      .from(searchUrls)
      .where(eq(searchUrls.url, url));
    return result || null;
  }

  async getAllSearchUrls(): Promise<SearchUrl[]> {
    return await this.db.select().from(searchUrls).orderBy(searchUrls.id);
  }

  async getEnabledSearchUrls(): Promise<SearchUrl[]> {
    return await this.db
      .select()
      .from(searchUrls)
      .where(eq(searchUrls.enabled, true))
      .orderBy(searchUrls.id);
  }

  async toggleSearchUrl(id: number, enabled: boolean): Promise<SearchUrl | null> {
    const [updated] = await this.db
      .update(searchUrls)
      .set({ enabled })
      .where(eq(searchUrls.id, id))
      .returning();
    return updated || null;
  }

  async getSearchUrlById(id: number): Promise<SearchUrl | null> {
    const [result] = await this.db
      .select()
      .from(searchUrls)
      .where(eq(searchUrls.id, id));
    return result || null;
  }

  async deleteSearchUrl(id: number): Promise<boolean> {
    const [deleted] = await this.db
      .delete(searchUrls)
      .where(eq(searchUrls.id, id))
      .returning();
    return !!deleted;
  }

  async getProgressBySearchUrlId(
    searchUrlId: number,
  ): Promise<Progress | null> {
    const [progress] = await this.db
      .select()
      .from(scrapingProgress)
      .where(eq(scrapingProgress.search_url_id, searchUrlId));

    return progress || null;
  }

  async saveProgress(progress: NewProgress): Promise<void> {
    await this.db
      .insert(scrapingProgress)
      .values({
        search_url_id: progress.search_url_id,
        last_processed_posting_id: progress.last_processed_posting_id,
        completed_count: progress.completed_count,
        total_count: progress.total_count,
        updated_at: new Date(),
      })
      .onConflictDoUpdate({
        target: scrapingProgress.search_url_id,
        set: {
          last_processed_posting_id: progress.last_processed_posting_id,
          completed_count: progress.completed_count,
          total_count: progress.total_count,
          updated_at: new Date(),
        },
      });
  }
}
