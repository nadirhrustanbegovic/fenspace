// Applies pending migrations from backend/mysql/migrations to the database in FENSPACE_DATABASE_URL.
// Usage: npm run db:migrate            (local copies whose name ends in _dev or _test)
//        npm run db:migrate -- --yes   (any other database, e.g. `web`: take a backup first)
import {
  applyMigrations,
  connect,
  describeTarget,
  hasFlag,
  isDisposableDatabase,
  parseDatabaseUrl,
  runScript,
} from "./lib.mjs";

await runScript(async () => {
  const target = parseDatabaseUrl(process.env.FENSPACE_DATABASE_URL);
  console.log(`Database: ${describeTarget(target)}`);
  if (!isDisposableDatabase(target.database) && !hasFlag("yes")) {
    throw new Error(
      `"${target.database}" is not a local copy (its name doesn't end in _dev or _test). ` +
        "Back it up first (see docs/integration/mysql.md), then run: npm run db:migrate -- --yes",
    );
  }

  const connection = await connect(target);
  try {
    const applied = await applyMigrations(connection, { log: (line) => console.log(line) });
    console.log(applied.length ? `Done: ${applied.length} migration(s) applied.` : "Up to date.");
  } finally {
    await connection.end();
  }
});
