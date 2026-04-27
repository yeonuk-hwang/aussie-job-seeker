import type { drizzle } from "drizzle-orm/bun-sqlite";
import { applicationStatuses } from "../schema";
import type { ApplicationStatus, NewApplicationStatus } from "../schema";
import { eq, asc } from "drizzle-orm";

export interface ApplicationStatusRepository {
  getAll(): Promise<ApplicationStatus[]>;
  getByName(name: string): Promise<ApplicationStatus | null>;
  create(data: NewApplicationStatus): Promise<ApplicationStatus>;
  delete(name: string): Promise<boolean>;
}

export class SQLiteApplicationStatusRepository implements ApplicationStatusRepository {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async getAll(): Promise<ApplicationStatus[]> {
    return this.db
      .select()
      .from(applicationStatuses)
      .orderBy(asc(applicationStatuses.name));
  }

  async getByName(name: string): Promise<ApplicationStatus | null> {
    const [result] = await this.db
      .select()
      .from(applicationStatuses)
      .where(eq(applicationStatuses.name, name));
    return result || null;
  }

  async create(data: NewApplicationStatus): Promise<ApplicationStatus> {
    const [saved] = await this.db
      .insert(applicationStatuses)
      .values(data)
      .returning();
    return saved!;
  }

  async delete(name: string): Promise<boolean> {
    const result = await this.db
      .delete(applicationStatuses)
      .where(eq(applicationStatuses.name, name));
    return (result as any).changes > 0;
  }
}
