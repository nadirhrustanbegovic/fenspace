// Gives an account a role: the only way to make someone an admin (D-41). Admins can give or
// take the moderator role on the site, but never the admin role, so a stolen admin session
// can't create more admins.
//
//   npm run admin:grant -- --email name.surname@student.ius.edu.ba
//   npm run admin:grant -- --email name.surname@student.ius.edu.ba --role moderator --reason "…"
//
// --role is admin (the default), moderator or student. Works on FENSPACE_DB_FILE (default
// data/fenspace.db). The change is written to the audit log as made by the server command.

import { grantRole } from "../src/admin.ts";
import { openDatabase } from "../src/database.ts";

/** The value after --name on the command line, or null. */
function option(name: string): string | null {
  const args = process.argv.slice(2);
  const index = args.indexOf(`--${name}`);
  return index !== -1 && index + 1 < args.length ? args[index + 1] : null;
}

const email = (option("email") ?? "").trim();
if (email.indexOf("@") === -1) {
  console.error("Give the account's email: --email name.surname@student.ius.edu.ba");
  process.exit(1);
}
const role = option("role") ?? "admin";
const reason = (option("reason") ?? "").trim() || "Granted with the server command";
const file = process.env.FENSPACE_DB_FILE ?? "data/fenspace.db";

const db = openDatabase(file);
try {
  const result = grantRole(db, email, role, reason, new Date());
  console.log(
    result.changed
      ? `${result.name}: ${result.from} -> ${result.to}. Recorded in the audit log.`
      : `${result.name} already has the role "${result.to}".`,
  );
} catch (error) {
  const message =
    typeof error === "object" && error !== null && "message" in error ? error.message : error;
  console.error(String(message));
  process.exitCode = 1;
}
db.close();
