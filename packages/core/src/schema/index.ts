import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const jobs = sqliteTable(
  "jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    posting_id: text("posting_id").notNull(),
    platform: text("platform", { enum: ["seek", "linkedin"] }).notNull(),
    company_name: text("company_name"),
    position: text("position").notNull(),
    url: text("url").notNull(),
    created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
      () => new Date(),
    ),
  },
  (table) => ({
    platform_posting_idx: uniqueIndex("platform_posting_idx").on(
      table.platform,
      table.posting_id,
    ),
  }),
);

export const jobAnalysis = sqliteTable("job_analysis", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  job_id: integer("job_id")
    .notNull()
    .references(() => jobs.id)
    .unique(),
  detail: text("detail"),
  location: text("location"),
  salary: text("salary"),
  skills: text("skills"),
  summary: text("summary"),
  created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
  updated_at: integer("updated_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

export const searchUrls = sqliteTable("search_urls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  url: text("url").notNull().unique(),
  title: text("title"),
  platform: text("platform", { enum: ["seek", "linkedin"] }).notNull(),
  enabled: integer("enabled", { mode: "boolean" }).default(true),
  created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

export const jobSearchUrls = sqliteTable(
  "job_search_urls",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    job_id: integer("job_id")
      .notNull()
      .references(() => jobs.id),
    search_url_id: integer("search_url_id")
      .notNull()
      .references(() => searchUrls.id),
    created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
      () => new Date(),
    ),
  },
  (table) => ({
    job_search_url_idx: uniqueIndex("job_search_url_idx").on(
      table.job_id,
      table.search_url_id,
    ),
  }),
);

export const scrapingProgress = sqliteTable("scraping_progress", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  search_url_id: integer("search_url_id")
    .notNull()
    .references(() => searchUrls.id)
    .unique(),
  last_processed_posting_id: text("last_processed_posting_id"),
  completed_count: integer("completed_count").default(0),
  total_count: integer("total_count"),
  created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
  updated_at: integer("updated_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type JobAnalysis = typeof jobAnalysis.$inferSelect;
export type NewJobAnalysis = typeof jobAnalysis.$inferInsert;
export type SearchUrl = typeof searchUrls.$inferSelect;
export type NewSearchUrl = typeof searchUrls.$inferInsert;
export type JobSearchUrl = typeof jobSearchUrls.$inferSelect;
export type NewJobSearchUrl = typeof jobSearchUrls.$inferInsert;
export type Progress = typeof scrapingProgress.$inferSelect;
export type NewProgress = typeof scrapingProgress.$inferInsert;

