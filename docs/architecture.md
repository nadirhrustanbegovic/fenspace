# FENSpace architecture

**Status:** Milestone 3 (Course Q&A) complete · **Last updated:** 2026-11-29
**Product brief:** [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) · **Decision log:** [decisions.md](decisions.md)

FENSpace is a single Next.js application (App Router, TypeScript, Tailwind CSS) that renders the
UI and runs all trusted server logic. Data access goes through interfaces ("ports") so the existing
university database can be connected later without touching the UI or the business rules. Until
then, a clearly labeled mock adapter serves fictional data from memory.

## 1. Request flow

```
Browser ──────────────────────────────────────────────────────────────────────────────
  Server-rendered pages · forms that post to Server Actions · no database or secrets
        │
        ▼
Next.js server (Node.js, self-hosted) ─────────────────────────────────────────────────
  src/proxy.ts                   optimistic checks: session cookie present? hide /dev tools
  src/app/**                     routes: thin pages that compose features and components
  src/features/*/actions.ts      Server Actions: validate input, call services, set cookies
  src/server/auth/session.ts     DAL: getViewer() / requireViewer() for the current user
  src/server/container.ts        services(): the single request-time entry point
  src/server/services/**         business rules + authorization
  src/server/ports/**            interfaces every data source implements
        │
        ▼
  src/server/adapters/mock/**    fictional in-memory data (today)
  src/server/adapters/<real>/**  existing database + approved storage (after discovery)
```

## 2. Layers and boundaries

| Layer       | Folder                                  | Responsibility                                                                     | May depend on                           |
| ----------- | --------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------- |
| Domain      | `src/domain`                            | Entity types, validation schemas, pure rules (eligibility, permissions, redirects) | `zod` only                              |
| Ports       | `src/server/ports`                      | Interfaces for accounts, catalog, auth gateway, mailer, dev tools                  | Domain                                  |
| Adapters    | `src/server/adapters/*`                 | Implement ports for one data source                                                | Ports, domain                           |
| Services    | `src/server/services`                   | Use cases and authorization; never talk to a database directly                     | Ports, domain                           |
| Composition | `src/server/compose.ts`, `container.ts` | Choose and wire adapters from configuration                                        | Everything server-side                  |
| Features    | `src/features/*`                        | Feature UI and Server Actions                                                      | Services (via `services()`), components |
| Components  | `src/components`                        | Shared UI; `ui/` holds the shadcn/ui primitives                                    | Domain types                            |
| Routes      | `src/app`                               | Pages and layouts                                                                  | Features, components, DAL               |

Boundaries are enforced, not just documented:

- ESLint blocks imports of `@/server/adapters` from UI code, and keeps `src/domain` free of
  Next.js, React and server imports (`eslint.config.mjs`).
- Server modules import `server-only`, so bundling one into browser code fails the build.
- `compose.ts` is the only file that knows which adapters exist.

## 3. Rendering model (Cache Components)

Next.js 16 runs with Cache Components and Partial Prefetching enabled. Each route has a static
shell (layout, navigation, headings, skeletons) that is served instantly, and personal or
data-driven parts stream in at request time.

Rules for contributors:

1. **Anything that reads the session, cookies, search params or data goes inside `<Suspense>`**
   with a meaningful fallback. Reading them outside a boundary is a build error.
2. **Always `await services()`** (from `@/server/container`) before using a service. It calls
   `io()`, which stops prerendering, so configuration and data are read per request and never
   baked into the static shell. This also makes the instant in-memory mock behave like real I/O.
3. **Never read `process.env` in render code**; use `services().config`.
4. **Check authorization where data is read or changed.** Layouts don't re-render on client
   navigation, so a layout check alone is not a security boundary. Every protected page section,
   Server Action and Route Handler calls `requireViewer()` (and `can()` for permissions).
5. **Static shells must not contain personal data.** They hold only chrome that is identical for
   every visitor.

## 4. Authentication, sessions and roles

**Eligibility.** Only addresses on the exact domain `student.ius.edu.ba` may register (configured
via `FENSPACE_ALLOWED_EMAIL_DOMAINS`; no subdomains). Addresses with a `+tag` are rejected,
because they deliver to the same mailbox and would allow several accounts (and votes) per person.
Students from every IUS faculty may join. Eligibility is checked on the server.

**Registration** (passwordless):

```
/register form ──► AuthService.register()
  validate (domain, program, guidelines) ─ rate limit (5 links / address / 15 min)
  address already has an account? ── yes ─► email "Sign in to FENSpace" link
                                  └─ no ──► email "Confirm your account" link
                                            (profile details travel inside the link record)
user opens link ─► /verify shows "Continue" ─► POST confirmSignInAction
  redeem link exactly once ─► create account (first time only) ─► session cookie ─► /dashboard
```

- **No account exists until the email is confirmed**, so nobody can claim another student's
  address or pre-register it under a name of their choosing.
- **Responses never reveal whether an address has an account** (registration and login always
  show "Check your inbox"; unknown addresses get a "create an account" email instead of a link).
- **The confirmation click** stops email security scanners (common with Microsoft 365) from
  using up one-time links by pre-opening them.
- **Links:** 256-bit random tokens, stored only as SHA-256 hashes, valid for 15 minutes, single
  use; requesting a new link invalidates older ones.
- **Sessions:** opaque random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` over HTTPS),
  valid for 30 days, stored server-side and revoked on logout. Suspended accounts lose access
  immediately, including existing sessions.
- **Redirects** after login are restricted to same-origin, non-auth paths (`safeRedirectPath`).
- **CSRF:** Server Actions are POST-only and Next.js verifies the `Origin` header.

**Roles.** `student`, `moderator`, `admin`. All checks go through `can(role, permission)` in
`src/domain/permissions.ts`. Registration always creates students; roles can only be changed by an
administrator (milestone 4), never by the user themselves.

**Mock vs. production.** The mock auth gateway keeps links and sessions in memory, "sends" email
to the dev mailbox (`/dev/mailbox`) and offers one-click sign-in as fictional demo accounts. The
production identity provider (an established library such as Better Auth or Auth.js with
magic links, or university SSO if available) will implement the same `AuthGateway` and `Mailer`
ports in the hardening milestone; `AuthService` and the UI stay unchanged.

## 5. Configuration

All configuration comes from environment variables and is validated by
`src/server/load-config.ts`. See [`.env.example`](../.env.example).

| Variable                         | Purpose                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `FENSPACE_ENV`                   | `development`, `test`, `staging` or `production`. Required when `NODE_ENV=production`.      |
| `FENSPACE_DATA_ADAPTER`          | Data source. Only `mock` exists until database discovery is done. **No default.**           |
| `FENSPACE_AUTH_PROVIDER`         | Identity provider. `mock` for now.                                                          |
| `FENSPACE_MAILER`                | Outgoing email. `mock` stores messages in the dev mailbox.                                  |
| `FENSPACE_FILE_STORAGE`          | Private file storage for uploads. `mock` keeps files in memory.                             |
| `FENSPACE_ALLOWED_EMAIL_DOMAINS` | Comma-separated, exact-match registration domains.                                          |
| `FENSPACE_APP_URL`               | Public origin for emailed links (prevents Host-header link poisoning). HTTPS in production. |

Safety guarantees:

- **No silent fallback to fictional data.** A missing data-adapter variable is an error.
- **Mock adapters are refused in production.** With `FENSPACE_ENV=production`, any `mock` value
  stops the server at startup (`src/instrumentation.ts`) and fails every request.
- **Mock mode is always visible.** A banner on every page says the data is fictional.
- `next build` needs no runtime configuration; values are read when the server starts.
- Development defaults live in the committed `.env.development` (no secrets). Real values go in
  the deployment environment or a git-ignored `.env.local`.

## 6. Database integration strategy

The existing database is an external system to investigate, not to replace.

1. **Discovery** with the database owners: [integration/discovery-checklist.md](integration/discovery-checklist.md).
2. **Mapping** of every app contract to existing data, verified rather than guessed:
   [integration/entity-mapping.md](integration/entity-mapping.md).
3. **Expected split (to be confirmed):** the university system owns identity, programs, courses,
   instructors, periods and offerings, which FENSpace reads, ideally read-only. Student content
   (notes, votes, questions, answers, ratings, follows, reports, activity) is app-owned and lives
   in an isolated namespace (a separate schema or prefixed tables) or a companion datastore, linked
   by the existing stable IDs. Nothing is created before the owners approve it.
4. **Implementation:** add `src/server/adapters/<name>/` implementing the ports, add the adapter
   name to `load-config.ts`, add a case in `compose.ts`, and select it via `FENSPACE_DATA_ADAPTER`.
   UI and services stay unchanged.
5. **Verification:** the service tests that currently run against the mock adapter become a
   shared adapter contract suite (vote uniqueness under concurrency, ranking, rating scope and
   threshold, visibility after moderation). An integration counts as working only when that suite
   passes against a non-production copy of the database.
6. **Changes to the existing database** (migrations, imports, writes) require explicit approval,
   a backup and a rollback plan, and are tested outside production first.

App contracts use opaque string IDs, so existing identifiers (integers, UUIDs or codes) pass
through unchanged. A real adapter must enforce uniqueness with database constraints and make link
redemption and votes atomic (for example `UPDATE ... WHERE used_at IS NULL`, or upserts).

## 7. Study Notes

**Structure.** Notes belong to a course offering (course + semester) and one of its teaching
weeks. The number of weeks per semester is data, not a constant. The semester shown by default
is the one running today, otherwise the most recent one; past semesters stay available and are
clearly labeled. The Study Notes and Course Q&A views of a course keep the selected semester when
switching between them.

**Ranking.** Each week card features the top visible note: most votes, then the newest, then the
stable ID, so ties are deterministic (`src/domain/ranking.ts`). The week page lists every
submission, sorted by votes (default) or newest.

**Votes.** One vote per student per note, toggleable. The client sends the desired state ("vote
on/off"), not a toggle, so retries are harmless. The server recomputes totals and never accepts a
count from the browser. The repository must guarantee one row per (target, voter); the mock
mirrors a unique constraint, and a test proves that concurrent duplicate requests count once.
After a vote the page re-renders (`refresh()`), so the featured note can change. Students can't
vote for their own notes (D-16).

**Uploads** (`POST /api/notes`, a Route Handler so the browser can show progress):

1. Same-origin check (CSRF), then session check. API routes bypass the proxy, which would buffer
   and silently cut off bodies over 10 MB.
2. Size limit checked from `Content-Length` before the body is read, then again on the file.
3. Field validation (title, description, week of that offering) and the "allowed to share"
   confirmation.
4. Content check: the file must actually contain a PDF signature, whatever its name or type.
5. Per-student rate limit (10 uploads per hour).
6. Stored under a random server-generated key. The original name is sanitized and only used as
   the download name.

**Files** (`GET /api/notes/:id/file`). Served only to signed-in students and only for visible
notes, with `Content-Type: application/pdf`, `nosniff`, `Cache-Control: private, no-store` and a
safe `Content-Disposition` (inline preview, or `?download=1`). Storage is private: there are no
public file URLs.

**Editing and removal.** Authors can edit the title and description of their own notes, or remove
them. Removal takes the note out of every list and ranking and deletes its file. Moderators can
hide notes in milestone 4.

## 7b. Course Q&A

Every course has a Q&A area with three tabs (`/courses/:id/qa?tab=overview|faq|discussion`).
Switching between Study Notes and Q&A keeps the course and semester.

**Overview.** The catalog description plus a per-semester overview: assessment, attendance,
recommended resources and study advice. Every section says where it comes from:
**Official** (verified, e.g. the syllabus) or **Student-reported**. A reminder points students to
the current syllabus as the authoritative source. Editing overviews is an admin task (milestone 4).

**Difficulty ratings** (`RatingService`):

- One score from 1 to 5 per student, semester (offering) and instructor. Submitting again replaces
  it; the repository guarantees uniqueness.
- Ratings belong to a course offering and instructor, never to an instructor as a person.
- Only aggregates are shown: per semester and instructor, plus a course-level figure. Groups
  with fewer than 5 ratings show "Not enough ratings yet" (`RATING_PRIVACY_THRESHOLD`, pending
  team approval).
- A student sees their own score; nobody else does.
- Semesters that haven't started can't be rated.

**FAQ and discussion share one Question entity** (`kind: "faq" | "discussion"`):

- **FAQ.** Moderators create entries. Students answer, optionally tagging the semester they took
  the course, and upvote. The most upvoted answer shows first; the alternatives sit behind a
  "Show more answers" toggle.
- **Promotion.** A moderator can move a good discussion question into the FAQ: its author,
  answers and votes move with it, so nothing is duplicated and attribution is kept.
- **Discussion.** Students ask questions (optionally tied to a semester), answer, reply to
  answers (one level deep, for readable mobile threads) and upvote questions, answers and replies.
- **Filters.** Latest, Popular and Unanswered, 10 per page.
- **Accepted vs. top voted.** Only the asker can mark an accepted answer; it is pinned first and
  is a separate badge from "Top voted".
- **Own content.** Authors can edit or remove their own questions, answers and replies. A removed
  answer stays as a placeholder while replies to it exist; removing the accepted answer
  un-resolves the question.
- **Voting.** Uses the same rules as notes: idempotent set-state votes, server-side totals, no
  self-votes. FAQ questions themselves are not votable.
- **Rate limit.** 30 posts per student per hour (questions, answers and replies combined).

Hiding and locking content by moderators, and reports, arrive with moderation in milestone 4.

## 8. Security baseline

In place now:

- Server-side validation (Zod) for every form.
- Eligibility, authorization and ownership checks in services and the DAL, not in the UI.
- Hashed one-time tokens; revocable sessions; rate limiting on emailed links.
- Generic responses that don't reveal whether an account exists.
- Security headers: `nosniff`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`.
- No `X-Powered-By` header.
- User-generated text rendered as text by React; the email body is plain text.
- No secrets in the repository; fictional fixtures only.
- Uploads: same-origin check, size limit, PDF content check, sanitized names, random storage
  keys, per-user rate limit; files served only through an authorized route.

Planned in the hardening milestone:

- Production identity provider and mailer.
- A nonce-based Content-Security-Policy compatible with Partial Prerendering.
- HSTS at the reverse proxy.
- Shared rate-limit store if the app runs on more than one process.
- Real private file storage, malware scanning of uploads, and a body-size limit at the reverse
  proxy (e.g. `client_max_body_size 21m`).
- Audit log for privileged actions (milestone 4).
- Dependency audit and a privacy and retention review.

## 9. Testing

| Suite      | Tool               | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                | Command                             |
| ---------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Unit       | Vitest             | Domain rules, config guard, rate limiting, auth flows with a fake clock, ranking, file checks, voting (idempotency, concurrency, own notes), uploads, editing and removal, Q&A (FAQ ranking, accepted vs. top voted, promotion, placeholders, ownership, pagination), difficulty ratings (uniqueness, privacy threshold, own score only), mock adapters, seed integrity                                                                               | `npm test`                          |
| End-to-end | Playwright         | Production build in mock mode, desktop and mobile Chromium: registration, magic links, sessions, logout, route protection, roles, navigation, course directory, weekly notes, sorting, voting, upload/preview/edit/remove, fake-PDF rejection, file access and CSRF protection, Q&A overview and ratings, FAQ answers, discussion filters, ask/answer/accept/reply with two users, edit/remove, moderator promotion and FAQ curation, mobile overflow | `npm run test:e2e`                  |
| Static     | ESLint, TypeScript | Architecture boundaries, strict types (`noUncheckedIndexedAccess`)                                                                                                                                                                                                                                                                                                                                                                                    | `npm run lint`, `npm run typecheck` |

CI (`.github/workflows/ci.yml`) runs all of them on every push and pull request.

## 10. Project structure

```
docs/                       product brief, architecture, decisions, integration discovery
src/
  app/
    (marketing)/            public landing page and community guidelines
    (auth)/                 login, register, check-email, verify
    (app)/                  signed-in shell: dashboard, notes, qa, courses, profile, admin
      courses/[courseId]/   notes (weeks), notes/[week], notes/upload, qa (tabs), qa/ask
      questions/[id]/       question thread: answers, replies, accept, edit, promote
    api/notes/              upload (POST) and file download (GET) Route Handlers
    dev/mailbox/            development-only mailbox
  components/
    ui/                     shadcn/ui primitives (Radix)
    layout/ forms/ feedback/ brand/ auth/
  domain/                   framework-free contracts and rules
  features/                 auth, courses, notes, qa (overview, ratings, FAQ, discussion, threads), voting, navigation
  lib/                      small shared helpers (routes, cookie name, utils)
  server/
    adapters/mock/          fictional in-memory data source
    auth/session.ts         Data Access Layer for the current user
    ports/                  data-source interfaces
    services/               use cases and authorization
    compose.ts container.ts composition root and request-time entry point
    load-config.ts config.ts
  instrumentation.ts        startup configuration check
  proxy.ts                  optimistic route protection
tests/
  unit/                     Vitest
  e2e/                      Playwright
```

## 11. Milestones

| #   | Milestone                                                                                                | Status                                          |
| --- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 0   | Discovery: database, identity, storage (runs in parallel)                                                | Checklist ready, waiting on the database owners |
| 1   | Foundation: stack, layout, public pages, auth flow (mock), route protection, ports, mock data, tests, CI | **Done**                                        |
| 2   | Study Notes: course directory, weekly cards, all submissions, PDF upload and preview, voting             | **Done** (on mock data and in-memory storage)   |
| 3   | Course Q&A: overview, difficulty ratings, curated FAQ, discussion, accepted answers                      | **Done** (on mock data)                         |
| 4   | Supporting: profile editing, following, activity, search, reports and moderation, admin catalog, roles   | Planned                                         |
| 5   | Hardening: real database, auth and storage adapters; CSP; deployment runbook                             | Planned                                         |
| 6   | Pilot with a small student group, then production readiness review                                       | Planned                                         |
