<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## FENSpace project rules

- Read `docs/PROJECT_CONTEXT.md` (product brief, primary reference) and `docs/architecture.md`
  before changing code. Record new decisions in `docs/decisions.md`.
- Work milestone by milestone and wait for the team's approval before starting the next one.
  Deferred features from the brief are out of scope unless requested.
- UI code (`src/app`, `src/components`, `src/features`) never imports data adapters; it goes
  through `await services()` from `@/server/container`. `src/domain` stays framework-free.
- With Cache Components, anything that reads the session, cookies, search params or data
  renders inside `<Suspense>`. Never read `process.env` in render code; use `services().config`.
- Every Server Action, Route Handler and protected page section re-checks the session with
  `requireViewer()` and permissions with `can()`. The proxy is only an optimistic check.
- Mock data is fictional. Never add real student, instructor or course records, or any secrets.
- Do not connect to, migrate or write to the existing database without explicit approval.
- Pin new dependencies to exact versions published at least 14 days earlier.
- Before finishing: `npm run check`, and `npm run test:e2e` for user-facing changes.
