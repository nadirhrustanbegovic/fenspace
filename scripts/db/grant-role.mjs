// Gives an account a role: the only way to make someone an admin (D-41).
// Usage: npm run admin:grant -- --email name@student.ius.edu.ba [--role admin] [--reason "..."]
//        --role is admin (default), moderator or student. Local copies (_dev, _test) need no
//        confirmation; any other database (e.g. `web`) needs --yes, like migrations.
// The change is recorded in audit_log as made by the server command. Never prints passwords.
import {
  connect,
  describeTarget,
  grantRole,
  hasFlag,
  isDisposableDatabase,
  parseDatabaseUrl,
  runScript,
} from "./lib.mjs";

function option(name) {
  const args = process.argv.slice(2);
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

await runScript(async () => {
  const email = option("email")?.trim();
  if (!email || !email.includes("@")) {
    throw new Error("Give the account's email: --email name@student.ius.edu.ba");
  }
  const role = option("role") ?? "admin";
  const reason = option("reason")?.trim() || "Granted with the server command";

  const target = parseDatabaseUrl(process.env.FENSPACE_DATABASE_URL);
  console.log(`Database: ${describeTarget(target)}`);
  if (!isDisposableDatabase(target.database) && !hasFlag("yes")) {
    throw new Error(`"${target.database}" is not a local copy. Add --yes to change it.`);
  }

  const connection = await connect(target);
  try {
    const result = await grantRole(connection, { email, role, reason });
    console.log(
      result.changed
        ? `${result.name}: ${result.from} -> ${result.to}. Recorded in the audit log.`
        : `${result.name} already has the role "${result.to}".`,
    );
  } finally {
    await connection.end();
  }
});
