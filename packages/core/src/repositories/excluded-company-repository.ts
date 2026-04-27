import type { drizzle } from "drizzle-orm/bun-sqlite";
import { excludedCompanies } from "../schema";
import type { ExcludedCompany, NewExcludedCompany } from "../schema";
import { eq } from "drizzle-orm";

export interface ExcludedCompanyRepository {
  addExcludedCompany(companyName: string): Promise<ExcludedCompany>;
  removeExcludedCompany(id: number): Promise<boolean>;
  getAllExcludedCompanies(): Promise<ExcludedCompany[]>;
  isExcluded(companyName: string): Promise<boolean>;
}

export class SQLiteExcludedCompanyRepository implements ExcludedCompanyRepository {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async addExcludedCompany(companyName: string): Promise<ExcludedCompany> {
    const normalized = companyName.trim();
    if (!normalized) {
      throw new Error("Company name cannot be empty");
    }

    const [existing] = await this.db
      .select()
      .from(excludedCompanies)
      .where(eq(excludedCompanies.company_name, normalized));

    if (existing) {
      return existing;
    }

    const newRecord: NewExcludedCompany = {
      company_name: normalized,
    };

    const [saved] = await this.db
      .insert(excludedCompanies)
      .values(newRecord)
      .returning();

    return saved!;
  }

  async removeExcludedCompany(id: number): Promise<boolean> {
    const [deleted] = await this.db
      .delete(excludedCompanies)
      .where(eq(excludedCompanies.id, id))
      .returning();
    return !!deleted;
  }

  async getAllExcludedCompanies(): Promise<ExcludedCompany[]> {
    return await this.db
      .select()
      .from(excludedCompanies)
      .orderBy(excludedCompanies.excluded_at);
  }

  async isExcluded(companyName: string): Promise<boolean> {
    const normalized = companyName.trim().toLowerCase();
    const all = await this.db.select().from(excludedCompanies);
    return all.some(
      (e) => e.company_name.toLowerCase().trim() === normalized,
    );
  }
}
