// Creates a local working copy of the team database from a mysqldump file, then applies
// the FENSpace migrations. The original database is never touched.
// Usage: npm run db:create-dev -- path/to/fenspace_database.sql [--replace]
// The target is FENSPACE_DATABASE_URL, whose database name must end in _dev.
// --replace deletes and recreates that _dev database if it already has tables.
import { readFile } from "node:fs/promises";
import {
  applyMigrations,
  connect,
  describeTarget,
  hasFlag,
  parseDatabaseUrl,
  quoteIdentifier,
  runScript,
} from "./lib.mjs";

await runScript(async () => {
  const dumpFile = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
  if (!dumpFile) throw new Error("Pass the dump file: npm run db:create-dev -- path/to/dump.sql");

  const target = parseDatabaseUrl(process.env.FENSPACE_DATABASE_URL);
  if (!/_dev$/i.test(target.database)) {
    throw new Error(
      `The copy's database name must end in _dev (FENSPACE_DATABASE_URL points at "${target.database}").`,
    );
  }
  console.log(`Creating ${describeTarget(target)} from ${dumpFile}`);
  const dump = await readFile(dumpFile, "utf8");
  if (!/CREATE TABLE `courses`/.test(dump)) {
    throw new Error("That file doesn't look like the team database dump (no `courses` table).");
  }

  const server = await connect(target, { selectDatabase: false });
  try {
    const [rows] = await server.query(
      "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?",
      [target.database],
    );
    if (Number(rows[0].n) > 0) {
      if (!hasFlag("replace")) {
        throw new Error(
          `"${target.database}" already has tables. Run again with --replace to recreate it.`,
        );
      }
      console.log(`Deleting the existing ${target.database} ...`);
      await server.query(`DROP DATABASE ${quoteIdentifier(target.database)}`);
    }
    await server.query(
      `CREATE DATABASE IF NOT EXISTS ${quoteIdentifier(target.database)} ` +
        "CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci",
    );
  } finally {
    await server.end();
  }

  const connection = await connect(target);
  try {
    console.log("Loading the dump ...");
    await connection.query(dump);
    await applyMigrations(connection, { log: (line) => console.log(line) });
    const [counts] = await connection.query(
      "SELECT (SELECT COUNT(*) FROM courses) AS courses, (SELECT COUNT(*) FROM majors) AS majors, " +
        "(SELECT COUNT(*) FROM semesters) AS semesters, " +
        "(SELECT COUNT(*) FROM course_offerings) AS offerings",
    );
    const summary = counts[0];
    console.log(
      `Done: ${summary.courses} courses, ${summary.majors} majors, ` +
        `${summary.semesters} semesters, ${summary.offerings} course offerings.`,
    );
  } finally {
    await connection.end();
  }
});
