# FENSpace architecture

**Status:** Milestone 4 (profiles, following, activity, search, moderation, admin) complete; team MySQL database connected (local copy) · **Last updated:** 2026-12-22
**Product brief:** [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) · **Decision log:** [decisions.md](decisions.md)

FENSpace is a single Next.js application (App Router, TypeScript, Tailwind CSS) that renders the
UI and runs all trusted server logic. Data access goes through interfaces ("ports"), so data sources
can change without touching the UI or the business rules. The team's MySQL database is connected
through the `mysql` adapter ([integration/mysql.md](integration/mysql.md)); a clearly labeled mock
adapter still serves fictional data from memory for development and end-to-end tests.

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
  src/server/adapters/mysql/**   team MySQL database (FENSPACE_DATA_ADAPTER=mysql)
  src/server/adapters/local/**   uploaded files in a private folder on disk
  src/server/adapters/mock/**    fictional in-memory data; development sign-in and dev mailbox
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

**Themes (D-37).** The light/dark choice never reaches the server, so it can't break the static
shell. An inline script in the root layout's `<head>` (`ThemeScript`, built from `THEME_SCRIPT` in
`src/components/theme/theme.ts`) sets `<html data-theme="light|dark">` before first paint;
`ThemeSync` re-applies it after React's development remount and follows other tabs and the
system setting. Colors come only from the CSS variables in `globals.css` (`:root` and
`[data-theme="dark"]`); use the semantic utilities (`bg-primary`, `text-primary-strong`,
`text-brand-ink`, …) and `dark:` variants instead of fixed colors such as `text-white`.
Anything that differs per theme without CSS (like the logo) renders both versions and hides one
with `dark:hidden` / `hidden dark:block`.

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
`src/domain/permissions.ts`. Registration always creates students. Admins give or take the moderator role on the site;
admin rights come only from the server command `npm run admin:grant` (D-41). Nobody changes their
own role or status, and admins can't change other admins.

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
| `FENSPACE_DATA_ADAPTER`          | Data source: `mysql` (team database) or `mock` (fictional). **No default.**                 |
| `FENSPACE_DATABASE_URL`          | `mysql://user:password@host:3306/db`. Secret: kept out of `AppConfig` (D-34).               |
| `FENSPACE_AUTH_PROVIDER`         | Identity provider. `mock` for now.                                                          |
| `FENSPACE_MAILER`                | Outgoing email. `mock` stores messages in the dev mailbox.                                  |
| `FENSPACE_FILE_STORAGE`          | Uploads: `local` (with `mysql`) or `mock` (in memory, with `mock`).                         |
| `FENSPACE_FILE_STORAGE_DIR`      | Private folder for `local` storage, outside `/public`.                                      |
| `FENSPACE_ALLOWED_EMAIL_DOMAINS` | Comma-separated, exact-match registration domains.                                          |
| `FENSPACE_APP_URL`               | Public origin for emailed links (prevents Host-header link poisoning). HTTPS in production. |

Safety guarantees:

- **No silent fallback to fictional data.** A missing data-adapter variable is an error.
- **Mock adapters are refused in production.** With `FENSPACE_ENV=production`, any `mock` value
  stops the server at startup (`src/instrumentation.ts`) and fails every request.
- **Mock mode is always visible.** A banner on every page says the data is fictional, or, with
  MySQL data, that sign-in is the development version.
- **Notes and files persist together.** `mysql` data requires `local` file storage, and `mock`
  data requires `mock` storage.
- `next build` needs no runtime configuration; values are read when the server starts.
- Development defaults live in the committed `.env.development` (no secrets). Real values go in
  the deployment environment or a git-ignored `.env.local`.

## 6. Database integration

The team database is a MySQL 8 schema (`web`) with the course catalog (faculties, majors,
courses, professors, semesters, offerings) and tables for students, notes, likes, questions and
answers. Setup, table usage and maintenance: [integration/mysql.md](integration/mysql.md).
Mapping of every contract: [integration/entity-mapping.md](integration/entity-mapping.md).

- **Adapter.** `src/server/adapters/mysql` implements the data ports with the `mysql2` driver and
  parameterized SQL (D-27). Table IDs are INTs; the app passes them as strings, and anything that
  isn't a valid ID matches nothing. Teaching weeks are derived from the semester's `week_count`.
- **Schema changes** are numbered files in `db/migrations`, each with a `.down.sql`, recorded in
  `fenspace_migrations`. They extend the team's tables and add the missing ones (D-28). The
  scripts only change a database whose name ends in `_dev` or `_test` unless given `--yes`.
- **Environments.** Development uses a local copy, `fenspace_dev`, created from the dump. The team
  database `web` is migrated only after a backup (D-29).
- **Guarantees from the database:** unique keys for likes, ratings and student emails (votes and
  ratings use upserts, so concurrent requests converge on one row); CHECK constraints for the
  rating score and year of study; foreign keys for every reference. Single-statement writes that
  lose a deadlock are retried.
- **Catalog caching.** Catalog tables are read in one go and cached for 60 seconds (D-35); edits
  made directly in MySQL appear within that time.
- **Still in memory** with MySQL: sign-in links, sessions and the dev mailbox, until the production
  identity provider is chosen (D-33). Uploaded files go to a private folder on disk (D-32).
- **Verification.** `npm run test:db` builds a throwaway database from `db/base-schema.sql` and the
  migrations, checks that the migrations roll back to the original schema, and runs the
  repositories and the main service flows against it.

## 6b. Navigation

Three tabs (D-38, D-39), defined once in `src/features/navigation/sections.ts` and shared by the desktop
header and the mobile tab bar. Each entry has a path pattern, so a tab stays highlighted on the
pages inside it; adding a tab is one entry plus its page.

- **Home** (`/dashboard`): the courses the student **follows** (D-40,
  `CourseService.listViewerCourses`), each with Study notes and Course Q&A buttons and a quick
  filter from six courses on, then **For you** and **Recent activity** (section 7c). A student who
  follows nothing is sent to Courses filtered to their program. Follow buttons sit on course cards,
  course headers and the profile.
- **Courses** (`/courses`): the directory of every course, with search and a program filter.
  Every page inside a course (`/courses/[id]/…`, `/questions/[id]`) belongs to this tab; the
  course header switches between Study notes and Course Q&A and keeps the semester.
- `/notes` and `/qa`, the former per-feature lists, redirect permanently to `/courses`
  (`next.config.ts`), keeping the query string.
- **Top Contributors** (`/contributors`, D-39): see below.

**Top Contributors.** `ContributionRepository.listTotals(range?)` returns per-student counts of
visible contributions (read-only; in MySQL one grouped `UNION ALL` query over notes, questions,
answers, replies and the four like tables). The points formula, tie-breaks and the "this
semester" period live in `src/domain/contributors.ts`. `ContributorService` adds display names and
programs (never emails or IDs), marks the viewer's row and reuses a ranking for 60 seconds.

**Animal avatars.** `avatarAnimalFor(userId)` (`src/domain/avatars.ts`) hashes the ID to one of 16
animals, so a student has the same avatar everywhere and nothing is stored. Services send only the
animal name to the browser. `AnimalAvatar` (`src/components/brand/animal-avatar.tsx`) draws the
inline SVG with the `--avatar` / `--avatar-foreground` theme colors. It is decorative
(`aria-hidden`) next to a visible name.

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
hide notes; a hidden note keeps its file (D-18), which moderators can still open from the queue.

## 7b. Course Q&A

Every course has a Q&A area with three tabs (`/courses/:id/qa?tab=overview|faq|discussion`).
Switching between Study Notes and Q&A keeps the course and semester.

**Overview.** The catalog description plus a per-semester overview: assessment, attendance,
recommended resources and study advice. Every section says where it comes from:
**Official** (verified, e.g. the syllabus) or **Student-reported**. A reminder points students to
the current syllabus as the authoritative source. Admins edit overviews in the catalog tools
(section 7d).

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

**Locked discussions.** A moderator can lock a question: nobody can add answers or replies, but
students can still read and vote (D-41).

## 7c. Profiles, activity and search (D-40)

- **Profiles** (`ProfileService`). `/people/<public ID>` shows a student's animal, name, program,
  year, standing (points and semester rank from `ContributorService.getStanding`) and their
  latest visible notes, questions and answers. The public ID is 16 random hex characters
  (`students.public_id`), so account numbers never appear in URLs; emails are never shown.
  Suspended students have no profile. `/profile` is the student's own view: program and year
  editing, followed courses, and their content including what moderators hid, with the reason
  from the audit log. Display names are corrected by an admin, so nobody can pose as someone else.
- **Following** (`FollowRepository`, `course_follows`). Idempotent follow and unfollow; the
  followed courses are the ones a student takes.
- **Activity** (`ActivityService`). Derived from the content on each request, never stored:
  _Recent activity_ lists others' notes, questions and answers in followed courses (12 newest);
  _For you_ lists answers to the student's questions, replies to their answers and their accepted
  answers (8 newest). "New" marks items after `students.activity_seen_at`, which Home moves
  forward after rendering (never backwards, never past the current time).
- **Search** (`SearchService`, `/search`). Courses, visible notes, questions and answers, 20 per
  group. Every word (up to six) must appear, case and accents ignored. MySQL uses `LIKE` with
  escaped wildcards on the `ai_ci` collation; full-text indexes would skip short words like "OS".

## 7d. Reports, moderation and admin (D-41)

- **Reports** (`ModerationService.report`). Students report visible notes, questions, answers and
  replies with a reason and optional details. One open report per student and item (a unique key
  on a generated column in MySQL), 10 reports per hour. **Nothing is hidden automatically.**
- **Queue** (`/admin/moderation`, moderators). Open reports grouped by item with a preview, the
  author and a link; hidden content with who hid it and why; closed reports. Moderators never see
  who reported. Actions: **hide** (resolves the item's open reports), **restore**, **dismiss** and,
  on questions, **lock/unlock**. Every action needs a reason. Hide and restore on Q&A keep
  `updatedAt`, so content isn't marked as edited. The account menu shows the open-report count.
- **Audit log** (`AuditLog`, `/admin/audit`, admins). Append-only: moderation, roles, suspensions,
  renames and catalog edits, with actor, target, reason and details. The server command writes
  entries with no actor.
- **Users** (`AdminService`, `/admin/users`). Search by name or email (admins are the only role
  that sees emails); give or take the moderator role, suspend or reactivate (a suspended account
  fails the session check on its next request), correct the display name.
- **Catalog** (`CatalogAdminService`, `/admin/catalog`). Only FENSpace's own data: semester dates
  and teaching weeks (fewer weeks hide the notes of the dropped weeks; adding them back shows them
  again), offerings and their professor, and course overviews. Courses and professors belong to
  the team database and are read-only.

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
- Append-only audit log for every moderator and admin action, each with a required reason
  (catalog edits excepted). Admin rights only from the server command.
- Reports rate-limited and deduplicated; reporters hidden from moderators; random public
  profile IDs instead of account numbers.

Planned in the hardening milestone:

- Production identity provider and mailer.
- A nonce-based Content-Security-Policy compatible with Partial Prerendering. The inline theme
  script (D-37) must get the nonce.
- HSTS at the reverse proxy.
- Shared rate-limit store if the app runs on more than one process.
- Real private file storage, malware scanning of uploads, and a body-size limit at the reverse
  proxy (e.g. `client_max_body_size 21m`).
- Dependency audit and a privacy and retention review.

## 9. Testing

| Suite      | Tool               | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Command                             |
| ---------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Unit       | Vitest             | Domain rules, config guard, rate limiting, auth flows with a fake clock, ranking, file checks, voting (idempotency, concurrency, own notes), uploads, editing and removal, Q&A (FAQ ranking, accepted vs. top voted, promotion, placeholders, ownership, pagination), difficulty ratings (uniqueness, privacy threshold, own score only), following, Home activity and "New" markers, profiles (no email, hidden content with reasons), search, reports (duplicates, rate limit), hide/restore/dismiss/lock with audit entries, roles and suspensions, catalog edits and overview parsing, mock adapters, seed integrity     | `npm test`                          |
| End-to-end | Playwright         | Production build in mock mode, desktop and mobile Chromium: registration, magic links, sessions, logout, route protection, roles, navigation, course directory, weekly notes, sorting, voting, upload/preview/edit/remove, fake-PDF rejection, file access and CSRF protection, Q&A overview and ratings, FAQ answers, discussion filters, ask/answer/accept/reply with two users, edit/remove, moderator promotion and FAQ curation, following and Home activity, search, profiles without email, report → hide → reason on the author's profile, admin granting moderator, admin pages closed to students, mobile overflow | `npm run test:e2e`                  |
| MySQL      | Vitest + MySQL 8   | Migrations apply and roll back to the original schema; every MySQL repository on a throwaway database (ID handling, search, semesters and weeks, unique likes, accounts and ratings under concurrency, Q&A visibility, migration 0003 backfills, follows, activity, reports with one open report per student, audit log, search, catalog writes, `admin:grant`); registration, note upload/download/vote/remove, ratings and Q&A through the real services. Needs `FENSPACE_TEST_DATABASE_URL`                                                                                                                               | `npm run test:db`                   |
| Static     | ESLint, TypeScript | Architecture boundaries, strict types (`noUncheckedIndexedAccess`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `npm run lint`, `npm run typecheck` |

CI (`.github/workflows/ci.yml`) runs the unit, end-to-end and static checks on every push and pull
request. The MySQL suite needs a database server and runs locally for now.

## 10. Project structure

```
db/
  base-schema.sql           the team database schema as received (no rows)
  migrations/               numbered schema changes, each with a .down.sql
docs/                       product brief, architecture, decisions, integration (MySQL guide)
scripts/db/                 db:create-dev, db:migrate, db:rollback, admin:grant
src/
  app/
    (marketing)/            public landing page and community guidelines
    (auth)/                 login, register, check-email, verify
    (app)/                  signed-in shell: dashboard (Home), courses, contributors, profile, people, search
      admin/                hub, moderation, users, audit, catalog (courses, offerings/overview)
      courses/[courseId]/   notes (weeks), notes/[week], notes/upload, qa (tabs), qa/ask
      questions/[id]/       question thread: answers, replies, accept, edit, promote
    api/notes/              upload (POST) and file download (GET) Route Handlers
    dev/mailbox/            development-only mailbox
  components/
    ui/                     shadcn/ui primitives (Radix)
    layout/ forms/ feedback/ brand/ auth/
    theme/                  theme script, sync and light/dark/system toggle
  domain/                   framework-free contracts and rules
  features/                 auth, courses, contributors, notes, qa (overview, ratings, FAQ, discussion, threads), voting, navigation,
                            activity, people, profile, search, moderation (report, hide, lock), admin
  lib/                      small shared helpers (routes, cookie name, utils)
  server/
    adapters/mysql/         team MySQL database
    adapters/local/         private file storage on disk
    adapters/mock/          fictional in-memory data; development sign-in and mailbox
    auth/session.ts         Data Access Layer for the current user
    ports/                  data-source interfaces
    services/               use cases and authorization
    compose.ts container.ts composition root and request-time entry point
    load-config.ts config.ts
  instrumentation.ts        startup configuration check
  proxy.ts                  optimistic route protection
tests/
  unit/                     Vitest
  db/                       Vitest against MySQL (npm run test:db)
  e2e/                      Playwright
```

## 11. Milestones

| #   | Milestone                                                                                                | Status                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 0   | Discovery: database, identity, storage (runs in parallel)                                                | Database mapped (2026-12-14); identity, storage open                                   |
| 1   | Foundation: stack, layout, public pages, auth flow (mock), route protection, ports, mock data, tests, CI | **Done**                                                                               |
| 2   | Study Notes: course directory, weekly cards, all submissions, PDF upload and preview, voting             | **Done** (on mock data and in-memory storage)                                          |
| 3   | Course Q&A: overview, difficulty ratings, curated FAQ, discussion, accepted answers                      | **Done** (on mock data)                                                                |
| 4   | Supporting: profile editing, following, activity, search, reports and moderation, admin catalog, roles   | **Done** (D-40, D-41)                                                                  |
| 5   | Hardening: real database, auth and storage adapters; CSP; deployment runbook                             | MySQL adapter and disk storage **done** (local copy); auth, mail, CSP, runbook planned |
| 6   | Pilot with a small student group, then production readiness review                                       | Planned                                                                                |
