import { test, expect, describe, beforeEach } from "bun:test";
import { SQLiteExcludedCompanyRepository } from "../../src/repositories/excluded-company-repository";
import { createTestDatabase } from "./test-utils/test-utils";
import type { drizzle } from "drizzle-orm/bun-sqlite";

describe("SQLiteExcludedCompanyRepository", () => {
  let db: ReturnType<typeof drizzle>;
  let repo: SQLiteExcludedCompanyRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    repo = new SQLiteExcludedCompanyRepository(db);
  });

  test("should add and retrieve excluded company", async () => {
    const result = await repo.addExcludedCompany("Acme Corp");
    expect(result.company_name).toBe("Acme Corp");
    expect(result.id).toBeDefined();
    expect(result.excluded_at).toBeDefined();

    const all = await repo.getAllExcludedCompanies();
    expect(all).toHaveLength(1);
    expect(all[0].company_name).toBe("Acme Corp");
  });

  test("should not duplicate excluded company", async () => {
    await repo.addExcludedCompany("Acme Corp");
    const result = await repo.addExcludedCompany("Acme Corp");
    expect(result.company_name).toBe("Acme Corp");

    const all = await repo.getAllExcludedCompanies();
    expect(all).toHaveLength(1);
  });

  test("should check if company is excluded", async () => {
    await repo.addExcludedCompany("Acme Corp");
    expect(await repo.isExcluded("Acme Corp")).toBe(true);
    expect(await repo.isExcluded("Other Corp")).toBe(false);
  });

  test("should remove excluded company", async () => {
    const added = await repo.addExcludedCompany("Acme Corp");
    const removed = await repo.removeExcludedCompany(added.id);
    expect(removed).toBe(true);

    const all = await repo.getAllExcludedCompanies();
    expect(all).toHaveLength(0);
    expect(await repo.isExcluded("Acme Corp")).toBe(false);
  });

  test("should return false when removing non-existent company", async () => {
    const removed = await repo.removeExcludedCompany(99999);
    expect(removed).toBe(false);
  });

  test("should throw on empty company name", async () => {
    expect(repo.addExcludedCompany("")).rejects.toThrow();
    expect(repo.addExcludedCompany("   ")).rejects.toThrow();
  });

  test("should normalize company name on check", async () => {
    await repo.addExcludedCompany("Acme Corp");
    expect(await repo.isExcluded("acme corp")).toBe(true);
    expect(await repo.isExcluded("  Acme Corp  ")).toBe(true);
  });
});
