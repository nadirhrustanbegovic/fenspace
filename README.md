# FENSpace

A student-made academic companion for IUS students, focused on courses of the Faculty of
Engineering and Natural Sciences (FENS):

- **Weekly study notes**, ranked by student votes.
- **Course Q&A**: course overviews, difficulty ratings, curated FAQs and open discussion.

FENSpace is an independent student project, not an official IUS service.

> **Status: milestone 3 (Course Q&A).** Sign-up and sign-in, the course directory, weekly Study
> Notes (upload, preview, voting, editing) and Course Q&A (overview, difficulty ratings, curated
> FAQ, discussion with answers, replies and accepted answers) work end to end on **fictional mock
> data**. Next: profiles, following, activity, reports and moderation (milestone 4).
> The existing university database is not connected yet (see
> [docs/integration](docs/integration/discovery-checklist.md)).

## Quick start

Requirements: Node.js 24 or newer, and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Development runs in **mock mode** (defaults in `.env.development`):

- All data is fictional and in memory. It resets when the server restarts.
- No email is sent. Sign-in and confirmation links appear in the **dev mailbox** at
  http://localhost:3000/dev/mailbox.
- The login page offers **development shortcuts** to sign in as a fictional student, moderator or
  administrator.
- A banner on every page reminds you that you are in mock mode.

To register, use any made-up address on the student domain, e.g. `test.user@student.ius.edu.ba`.
Then open the dev mailbox and follow the link.

## Scripts

| Command                       | What it does                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Development server with hot reload                                                                                                |
| `npm run build` / `npm start` | Production build / server (requires `FENSPACE_*` variables; see below)                                                            |
| `npm run lint`                | ESLint, including architecture boundary rules                                                                                     |
| `npm run typecheck`           | Generates route types and runs the TypeScript compiler                                                                            |
| `npm test`                    | Unit tests (Vitest)                                                                                                               |
| `npm run test:e2e`            | End-to-end tests (Playwright): builds the app and runs it in mock mode on port 3100. First run: `npx playwright install chromium` |
| `npm run check`               | Lint, type check and unit tests                                                                                                   |
| `npm run format`              | Prettier, including Tailwind class sorting                                                                                        |

## Configuration

All settings are environment variables, documented in [`.env.example`](.env.example).

- `.env.development` holds non-secret development defaults and is committed.
- Put machine-specific overrides in `.env.local` (git-ignored). Never commit secrets.
- There is **no default data source**. `FENSPACE_DATA_ADAPTER` must be set explicitly.
- **Mock adapters are refused when `FENSPACE_ENV=production`.** The server will not start, so
  fictional data can never reach a production deployment by accident.

## How it is built

- **Next.js 16** (App Router, Cache Components) with TypeScript, **Tailwind CSS 4** and
  **shadcn/ui** on Radix primitives. Zod handles validation.
- All data access goes through **ports** (interfaces) in `src/server/ports`. Today a mock adapter
  implements them; the real database adapter will be added after discovery, without changes to
  the UI.
- Authorization happens on the server, in services and the data access layer, never only in
  the UI.

Read [docs/architecture.md](docs/architecture.md) before contributing. It covers the layers, the
rules for Cache Components (`<Suspense>` and `await services()`), authentication, configuration
and the integration plan.

## Documentation

- [Product brief](docs/PROJECT_CONTEXT.md): requirements and scope (primary reference)
- [Architecture](docs/architecture.md)
- [Decision log](docs/decisions.md): decisions and open questions
- [Database discovery checklist](docs/integration/discovery-checklist.md): for the database owners
- [Entity mapping](docs/integration/entity-mapping.md)

## Notes

- Next.js collects anonymous build telemetry by default. Opt out with `npx next telemetry disable`.
- Dependencies are pinned to exact versions that were published at least two weeks before
  adoption (see the decision log).
