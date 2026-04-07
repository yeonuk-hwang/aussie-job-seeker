import { describe, it, expect } from "bun:test";
import { loadSavedQueries, getQueryByAlias, listQueryAliases } from "../src/services/query.service";

describe("Query Service", () => {
  describe("loadSavedQueries", () => {
    it("should load queries from queries.json", () => {
      const queries = loadSavedQueries();
      expect(queries.length).toBeGreaterThan(0);
      expect(queries[0]).toHaveProperty("alias");
      expect(queries[0]).toHaveProperty("sql");
    });
  });

  describe("getQueryByAlias", () => {
    it("should return SQL for a valid alias", () => {
      const aliases = listQueryAliases();
      if (aliases.length > 0) {
        const sql = getQueryByAlias(aliases[0]!);
        expect(sql).not.toBeNull();
        expect(sql!.toLowerCase()).toContain("select");
      }
    });

    it("should return null for unknown alias", () => {
      const result = getQueryByAlias("__nonexistent_alias_xyz__");
      expect(result).toBeNull();
    });
  });

  describe("listQueryAliases", () => {
    it("should return array of alias strings", () => {
      const aliases = listQueryAliases();
      expect(Array.isArray(aliases)).toBe(true);
      expect(aliases.length).toBeGreaterThan(0);
      aliases.forEach((a) => expect(typeof a).toBe("string"));
    });
  });
});
