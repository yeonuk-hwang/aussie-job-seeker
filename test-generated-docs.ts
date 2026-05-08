import { createCore } from "./packages/core/src/di/container.js";
import { APP_PATHS } from "./packages/config/src/paths.js";
import { join } from "path";

const DB_PATH = join(APP_PATHS.data, "jobs-prod.sqlite");

async function main() {
  const core = createCore({ databasePath: DB_PATH });
  console.log("core.generatedDocs:", core.generatedDocs);
  const docs = await core.generatedDocs.listAll();
  console.log("docs count:", docs.length);
  for (const doc of docs) {
    console.log("doc:", doc.id, doc.job_id, doc.status, doc.output_dir);
  }
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
