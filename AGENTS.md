## FENSpace project rules

- Read `docs/PROJECT_CONTEXT.md` (product brief, primary reference) and `docs/architecture.md`
  before changing code. Record new decisions in `docs/decisions.md`.
- Work milestone by milestone and wait for the team's approval before starting the next one.
  Deferred features from the brief are out of scope unless requested.
- The app is `frontend/` (Vite, React) and `backend/` (Express, SQLite), each with its own
  `package.json` (D-42). Use only what `docs/course-technologies.md` marks Taught or Shown. Where
  it has gaps, follow D-44 and note any new step beyond the list in `docs/decisions.md`. The
  syntax to avoid is listed in `docs/architecture.md` section 9; search for it before finishing.
- The frontend never touches the database; it calls the backend's `/api` routes with `fetch()`.
  Shared types live in `frontend/src/types.ts`. Never read `process.env` in frontend code.
- Every backend route that needs an account re-checks the session and the permission on the
  server, in middleware. Hiding a button in the frontend is never the protection.
- Check all input on the server (trim, length, allowed values) and return 400 with a JSON
  error. SQL always uses `?` placeholders.
- Mock data is fictional. Never add real student, instructor or course records, or any secrets.
  `backend/data/` (the SQLite file and uploads) is git-ignored because it holds the team's
  catalog data and accounts. `npm run db:copy -- --replace` empties it: never run it without a
  backup and the team's go-ahead.
- Do not connect to, migrate or write to the team database `web` without explicit approval.
  The MySQL tools in `backend/` read the login from the root `.env.local`; never print or
  commit it.
- Pin new dependencies to exact versions published at least 14 days earlier.
- Before finishing: `npm run check` in `backend/` and `frontend/`, `npm run format:check` in
  the root, and the end-to-end tests (`npm run test:e2e` in `frontend/`) for user-facing
  changes.
