import type { drizzle } from "drizzle-orm/bun-sqlite";
import { searchUrls } from "../schema";
import type { SearchUrl, NewSearchUrl } from "../schema";
import { eq } from "drizzle-orm";

export interface SearchUrlRepository {
  saveSearchUrl(searchUrl: NewSearchUrl): Promise<SearchUrl>;
  getSearchUrlByUrl(url: string): Promise<SearchUrl | null>;
  getAllSearchUrls(): Promise<SearchUrl[]>;
  getEnabledSearchUrls(): Promise<SearchUrl[]>;
  toggleSearchUrl(id: number, enabled: boolean): Promise<SearchUrl | null>;
  getSearchUrlById(id: number): Promise<SearchUrl | null>;
  updateSearchUrl(id: number, data: Partial<NewSearchUrl>): Promise<SearchUrl | null>;
  deleteSearchUrl(id: number): Promise<boolean>;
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

  async updateSearchUrl(id: number, data: Partial<NewSearchUrl>): Promise<SearchUrl | null> {
    const [updated] = await this.db
      .update(searchUrls)
      .set(data)
      .where(eq(searchUrls.id, id))
      .returning();
    return updated || null;
  }

  async deleteSearchUrl(id: number): Promise<boolean> {
    const [deleted] = await this.db
      .delete(searchUrls)
      .where(eq(searchUrls.id, id))
      .returning();
    return !!deleted;
  }

}
