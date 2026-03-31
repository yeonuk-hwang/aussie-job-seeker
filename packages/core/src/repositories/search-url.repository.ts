import { getDatabase } from "../db";
import { searchUrls, jobSearchUrls, scrapingProgress } from "../schema";
import type { SearchUrl, NewSearchUrl, Progress, NewProgress } from "../schema";
import { eq } from "drizzle-orm";

export class SearchUrlRepository {
  async saveSearchUrl(searchUrl: NewSearchUrl): Promise<SearchUrl> {
    const db = getDatabase();

    const [existing] = await db
      .select()
      .from(searchUrls)
      .where(eq(searchUrls.url, searchUrl.url));

    if (existing) {
      return existing;
    }

    const [saved] = await db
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
    const db = getDatabase();
    const [result] = await db
      .select()
      .from(searchUrls)
      .where(eq(searchUrls.url, url));
    return result || null;
  }

  async getProgressBySearchUrlId(
    searchUrlId: number,
  ): Promise<Progress | null> {
    const db = getDatabase();
    const [progress] = await db
      .select()
      .from(scrapingProgress)
      .where(eq(scrapingProgress.search_url_id, searchUrlId));

    return progress || null;
  }

  async saveProgress(progress: NewProgress): Promise<void> {
    const db = getDatabase();

    await db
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