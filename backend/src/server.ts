// Starts the FENSpace API: `npm run dev` (restarts on save) or `npm start`.

import fs from "node:fs";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./database.ts";
import { seedDemoData } from "./demo-seed.ts";
import { removeExpiredUploads } from "./files.ts";

const config = loadConfig();
const db = openDatabase(config.databaseFile);
fs.mkdirSync(config.uploadsDir, { recursive: true });
if (config.seed === "demo" && seedDemoData(db, config.allowedEmailDomains[0], new Date())) {
  console.log("Added the fictional demo programs, courses and accounts.");
}
removeExpiredUploads(db, config.uploadsDir, new Date());
const app = createApp(config, db);

app.listen(config.port, () => {
  console.log(
    `FENSpace API on http://localhost:${config.port}/api (database: ${config.databaseFile})`,
  );
});
