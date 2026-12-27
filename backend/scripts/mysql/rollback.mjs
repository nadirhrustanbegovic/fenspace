// Undoes the most recent migration in the database in FENSPACE_DATABASE_URL.
// Usage: npm run db:rollback            (local copies whose name ends in _dev or _test)
//        npm run db:rollback -- --yes   (any other database: take a backup first)
import {
  connect,
  describeTarget,
  hasFlag,
  isDisposableDatabase,
  parseDatabaseUrl,
  rollbackLatest,
  runScript,
} from "./lib.mjs";

await runScript(async () => {
  const target = parseDatabaseUrl(process.env.FENSPACE_DATABASE_URL);
  console.log(`Database: ${describeTarget(target)}`);
  if (!isDisposableDatabase(target.database) && !hasFlag("yes")) {
    throw new Error(
      `"${target.database}" is not a local copy. Back it up first, then run: npm run db:rollback -- --yes`,
    );
  }

  const connection = await connect(target);
  try {
    const name = await rollbackLatest(connection, { log: (line) => console.log(line) });
    console.log(name ? `Done: ${name} rolled back.` : "No migration has been applied.");
  } finally {
    await connection.end();
  }
});
