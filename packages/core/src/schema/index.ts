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
    
    // Raw detail from scraping
    raw_detail: text("raw_detail"),
    
    // LLM Analysis Fields
    company_summary: text("company_summary"),
    position_summary: text("position_summary"),
    requirements_summary: text("requirements_summary"),
    tech_stack: text("tech_stack"), // JSON array stored as string
    
    // Location
    location_suburb: text("location_suburb"),
    location_city: text("location_city"),
    
    // Work type and model
    work_type: text("work_type", { 
      enum: ["FULL_TIME", "PART_TIME", "CONTRACT", "CASUAL"] 
    }),
    work_model: text("work_model", { 
      enum: ["ON_SITE", "HYBRID", "FULLY_REMOTE"] 
    }),
    
    // Posted date
    posted_at: text("posted_at"), // YYYY-MM-DD format
    
    // Filtering fields
    is_filtered: integer("is_filtered", { mode: "boolean" }).default(false),
    filter_category: text("filter_category", {
      enum: [
        "CITIZENSHIP_OR_PR",
        "REQUIRES_WORKING_RIGHTS", 
        "SECURITY_CLEARANCE",
        "LOCATION_MODEL",
        "NON_SOFTWARE_ENGINEERING",
      ]
    }),
    filter_explanation: text("filter_explanation"),

    // Analysis metadata
    analyzed_at: integer("analyzed_at", { mode: "timestamp" }),
    created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
      () => new Date(),
    ),
    updated_at: integer("updated_at", { mode: "timestamp" }).$defaultFn(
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

export const excludedCompanies = sqliteTable("excluded_companies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  company_name: text("company_name").notNull().unique(),
  excluded_at: integer("excluded_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

export const applicationStatuses = sqliteTable("application_statuses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  display_name: text("display_name").notNull(),
  color: text("color"),
  created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

export const jobApplications = sqliteTable("job_applications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  job_id: integer("job_id")
    .notNull()
    .references(() => jobs.id),
  status: text("status").notNull(),
  notes: text("notes"),
  changed_at: integer("changed_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

export const techStacks = sqliteTable(
  "tech_stacks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    canonical_name: text("canonical_name").notNull(),
    normalized_name: text("normalized_name").notNull().unique(),
    category: text("category"),
    created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
      () => new Date(),
    ),
  },
  (table) => ({
    normalized_idx: uniqueIndex("tech_stacks_normalized_idx").on(
      table.normalized_name,
    ),
  }),
);

export const jobTechStacks = sqliteTable(
  "job_tech_stacks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    job_id: integer("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    tech_stack_id: integer("tech_stack_id")
      .notNull()
      .references(() => techStacks.id, { onDelete: "cascade" }),
    created_at: integer("created_at", { mode: "timestamp" }).$defaultFn(
      () => new Date(),
    ),
  },
  (table) => ({
    job_tech_idx: uniqueIndex("job_tech_idx").on(
      table.job_id,
      table.tech_stack_id,
    ),
  }),
);

export const generatedDocs = sqliteTable("generated_docs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  job_id: integer("job_id").notNull(),
  output_dir: text("output_dir").notNull(),
  status: text("status", { enum: ["generating", "completed", "failed"] }).notNull().default("generating"),
  cv_pdf_path: text("cv_pdf_path"),
  cv_yaml_path: text("cv_yaml_path"),
  cover_letter_pdf_path: text("cover_letter_pdf_path"),
  cover_letter_typ_path: text("cover_letter_typ_path"),
  error_message: text("error_message"),
  generated_at: integer("generated_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
  updated_at: integer("updated_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

// Export types
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type SearchUrl = typeof searchUrls.$inferSelect;
export type NewSearchUrl = typeof searchUrls.$inferInsert;
export type JobSearchUrl = typeof jobSearchUrls.$inferSelect;
export type NewJobSearchUrl = typeof jobSearchUrls.$inferInsert;
export type ExcludedCompany = typeof excludedCompanies.$inferSelect;
export type NewExcludedCompany = typeof excludedCompanies.$inferInsert;
export type ApplicationStatus = typeof applicationStatuses.$inferSelect;
export type NewApplicationStatus = typeof applicationStatuses.$inferInsert;
export type JobApplication = typeof jobApplications.$inferSelect;
export type NewJobApplication = typeof jobApplications.$inferInsert;
export type TechStack = typeof techStacks.$inferSelect;
export type NewTechStack = typeof techStacks.$inferInsert;
export type JobTechStack = typeof jobTechStacks.$inferSelect;
export type NewJobTechStack = typeof jobTechStacks.$inferInsert;
export type GeneratedDoc = typeof generatedDocs.$inferSelect;
export type NewGeneratedDoc = typeof generatedDocs.$inferInsert;

// Work type enum
export type WorkType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "CASUAL";

// Work model enum
export type WorkModel = "ON_SITE" | "HYBRID" | "FULLY_REMOTE";

// Filter category enum
export type FilterCategory = 
  | "CITIZENSHIP_OR_PR" 
  | "REQUIRES_WORKING_RIGHTS" 
  | "SECURITY_CLEARANCE" 
  | "LOCATION_MODEL"
  | "NON_SOFTWARE_ENGINEERING";
