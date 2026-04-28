import { defineConfig } from "drizzle-kit";
import { loadConfig } from "@aussie-job-seeker/config";

const config = loadConfig();

export default defineConfig({
  out: "./drizzle",
  schema: "./src/schema/index.ts",
  dialect: "sqlite",
  dbCredentials: {
    url: config.database.path,
  },
} as any);
