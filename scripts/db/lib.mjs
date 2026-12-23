// Shared helpers for the database scripts (`npm run db:*`) and the MySQL test suite.
// Plain JavaScript so Node runs it directly; never prints passwords.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../db/migrations/", import.meta.url));
export const BASE_SCHEMA_FILE = fileURLToPath(new URL("../../db/base-schema.sql", import.meta.url));

const MIGRATION_FILE = /^(\d{4}_[a-z0-9_]+)\.sql$/;
const DATABASE_NAME = /^[A-Za-z0-9_]{1,64}$/;

/**
 * Parses a `mysql://user:password@host:port/database` URL. User and password may be
 * percent-encoded (needed for characters such as @ : / # in a password).
 * @param {string | undefined} url
 * @param {string} variableName shown in error messages
 */
export function parseDatabaseUrl(url, variableName = "FENSPACE_DATABASE_URL") {
  if (!url) throw new Error(`${variableName} is not set. Add it to .env.local.`);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${variableName} is not a valid URL (mysql://user:password@host:3306/db).`);
  }
  if (parsed.protocol !== "mysql:") {
    throw new Error(`${variableName} must start with mysql://`);
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!DATABASE_NAME.test(database)) {
    throw new Error(`${variableName} must end with a database name, e.g. /fenspace_dev.`);
  }
  if (parsed.username === "USER" || parsed.password === "PASSWORD") {
    throw new Error(
      `Replace USER and PASSWORD in ${variableName} (.env.local) with your MySQL login.`,
    );
  }
  return {
    host: parsed.hostname || "localhost",
    port: parsed.port ? Number(parsed.port) : 3306,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
  };
}

/** `user@host:port/database`, safe to print. */
export function describeTarget(target) {
  return `${target.user}@${target.host}:${target.port}/${target.database}`;
}

/** Throwaway and local-copy databases can be changed without confirmation. */
export function isDisposableDatabase(name) {
  return /_(dev|test)$/i.test(name);
}

/**
 * Opens a connection that may run whole SQL files.
 * @param {{ host: string; port: number; user: string; password: string; database: string }} target
 * @param {{ selectDatabase?: boolean }} [options]
 */
export function connect(target, { selectDatabase = true } = {}) {
  return mysql.createConnection({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: selectDatabase ? target.database : undefined,
    charset: "UTF8MB4_0900_AI_CI",
    timezone: "Z",
    multipleStatements: true,
  });
}

export function quoteIdentifier(name) {
  if (!DATABASE_NAME.test(name)) throw new Error(`Unsafe identifier: ${name}`);
  return `\`${name}\``;
}

async function ensureMigrationTable(connection) {
  await connection.query(
    "CREATE TABLE IF NOT EXISTS `fenspace_migrations` (" +
      "`name` varchar(255) NOT NULL, " +
      "`applied_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP, " +
      "PRIMARY KEY (`name`)" +
      ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci",
  );
}

/** Migration names in order, e.g. "0001_fenspace_integration". */
export async function listMigrations(dir = MIGRATIONS_DIR) {
  return (await readdir(dir))
    .map((file) => MIGRATION_FILE.exec(file)?.[1])
    .filter((name) => name !== undefined)
    .sort();
}

export async function listAppliedMigrations(connection) {
  await ensureMigrationTable(connection);
  const [rows] = await connection.query("SELECT `name` FROM `fenspace_migrations` ORDER BY `name`");
  return rows.map((row) => row.name);
}

/**
 * Applies every migration that hasn't run yet, in order. A migration is recorded only after
 * all of its statements succeeded.
 * @returns {Promise<string[]>} names of the migrations applied now
 */
export async function applyMigrations(connection, { dir = MIGRATIONS_DIR, log = () => {} } = {}) {
  const applied = new Set(await listAppliedMigrations(connection));
  const done = [];
  for (const name of await listMigrations(dir)) {
    if (applied.has(name)) continue;
    log(`Applying ${name} ...`);
    await connection.query(await readFile(path.join(dir, `${name}.sql`), "utf8"));
    await connection.query("INSERT INTO `fenspace_migrations` (`name`) VALUES (?)", [name]);
    done.push(name);
  }
  return done;
}

/**
 * Undoes the most recently applied migration with its `.down.sql` file.
 * @returns {Promise<string | null>} the migration rolled back, or null if none was applied
 */
export async function rollbackLatest(connection, { dir = MIGRATIONS_DIR, log = () => {} } = {}) {
  const applied = await listAppliedMigrations(connection);
  const latest = applied.at(-1);
  if (!latest) return null;
  log(`Rolling back ${latest} ...`);
  await connection.query(await readFile(path.join(dir, `${latest}.down.sql`), "utf8"));
  await connection.query("DELETE FROM `fenspace_migrations` WHERE `name` = ?", [latest]);
  return latest;
}

/** Command-line flags such as --yes. */
export function hasFlag(name) {
  return process.argv.slice(2).includes(`--${name}`);
}

/** Runs a script body and turns errors into a short message and exit code 1. */
export async function runScript(main) {
  try {
    await main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`\nError: ${message}`);
    process.exitCode = 1;
  }
}

export const GRANTABLE_ROLES = ["admin", "moderator", "student"];

/**
 * Sets an account's role and records it in audit_log with no actor ("server command"), in
 * one transaction. The only way to make someone an admin (D-41).
 * @returns {Promise<{ name: string; from: string; to: string; changed: boolean }>}
 */
export async function grantRole(connection, { email, role, reason }) {
  if (!GRANTABLE_ROLES.includes(role)) {
    throw new Error(`The role must be one of: ${GRANTABLE_ROLES.join(", ")}`);
  }
  const [rows] = await connection.query(
    "SELECT student_id, first_name, last_name, role FROM students WHERE email = ? LIMIT 1",
    [email.trim().toLowerCase()],
  );
  const student = rows[0];
  if (!student) throw new Error(`No account uses ${email}.`);
  const name = `${student.first_name} ${student.last_name}`.trim();
  if (student.role === role) return { name, from: role, to: role, changed: false };

  await connection.beginTransaction();
  try {
    await connection.query("UPDATE students SET role = ? WHERE student_id = ?", [
      role,
      student.student_id,
    ]);
    await connection.query(
      "INSERT INTO audit_log (actor_id, action, target_type, target_id, reason, details, created_at) " +
        "VALUES (NULL, 'account.role', 'account', ?, ?, ?, UTC_TIMESTAMP())",
      [
        String(student.student_id),
        reason.slice(0, 500),
        JSON.stringify({ from: student.role, to: role, via: "server command" }),
      ],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  }
  return { name, from: student.role, to: role, changed: true };
}
