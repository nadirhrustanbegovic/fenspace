# FENSpace architecture

**Status:** Milestones 1 to 4 rebuilt with the course technologies (D-42 to D-52); hardening is
next · **Last updated:** 2026-12-27
**Product brief:** [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) · **Decision log:**
[decisions.md](decisions.md) · **API routes:** [api.md](api.md) · **Allowed technologies:**
[course-technologies.md](course-technologies.md)

FENSpace has two parts, each in its own folder with its own `package.json`:

- **`frontend/`**: a React app built with Vite. It holds the pages, components and CSS, and it
  talks to the backend only with `fetch()`.
- **`backend/`**: an Express app that serves a JSON API under `/api` and stores everything in
  one SQLite file.

Both use only what [course-technologies.md](course-technologies.md) marks Taught or Shown. Where
the course has gaps, the smallest step beyond it is taken and recorded in the decision log
(D-44). Section 9 lists the rules that follow from this.

## 1. How it fits together

```
Browser: React pages (frontend/, Vite, React Router)
   │  fetch("/api/...")  JSON
   ▼
Vite dev server :5173  ──proxy /api──▶  Express API :3001 (backend/)
                                          middleware.ts   logging, origin check, who is signed in,
                                                          permission checks, 404, errors
                                          routes/*.ts     check input, call the database, respond
                                          database.ts     SQLite file backend/data/fenspace.db
                                          data/uploads/   uploaded PDFs (private, never served as is)
```

The browser only ever talks to one origin. Vite forwards `/api` to the backend, so no CORS setup
is needed. A production build (`vite build`) gives static files in `frontend/dist/`. Serving them
together with the API under one address is part of hardening (section 8). Until an email service
is chosen, the API refuses to start with `FENSPACE_ENV=production`.

The catalog (faculties, programs, courses, professors, semesters) comes from the team's MySQL
database. A development tool copies it into SQLite once (section 6). The app itself never
connects to MySQL.

## 2. Folders

| Folder or file                               | Holds                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------- |
| `frontend/src/main.tsx`                      | Entry point and all page routes                                       |
| `frontend/src/pages/`                        | One component per page, with its CSS Module                           |
| `frontend/src/components/`                   | Shared components: headers, layouts, account menu, form fields,       |
|                                              | icons, posts, votes, the report and moderation forms                  |
| `frontend/src/contexts/`, `hooks/`           | Theme and sign-in contexts; custom Hooks such as `useAuth` and        |
|                                              | `useApiData` (loads one API address, with loading and error states)   |
| `frontend/src/api.ts`                        | `getJson`, `sendJson`, `postJson` and `uploadPdf`, the only places    |
|                                              | that call `fetch()`                                                   |
| `frontend/src/types.ts`                      | Types for the data the API returns                                    |
| `frontend/src/paths.ts`, `format.ts`         | Page and API addresses; dates, file sizes and plurals                 |
| `frontend/src/labels.ts`, `avatars.ts`       | Display labels and limits; the animal avatar for a profile ID         |
| `frontend/src/global.css`                    | Color tokens (light and dark), buttons, forms, alerts, layout helpers |
| `frontend/public/`                           | Logo, icons and animal avatars (light and dark SVG files), favicon    |
| `frontend/e2e/`                              | Playwright end-to-end tests                                           |
| `backend/src/server.ts`                      | Starts the API                                                        |
| `backend/src/app.ts`                         | Creates the Express app: middleware, routes, error handling           |
| `backend/src/config.ts`                      | Reads and checks the settings                                         |
| `backend/src/middleware.ts`                  | Logging, origin check, session, `requireViewer`, `requirePermission`, |
|                                              | not found and errors                                                  |
| `backend/src/routes/`                        | One `express.Router()` per area, mounted under `/api`                 |
| `backend/src/database.ts`                    | Opens SQLite and creates the tables                                   |
| `backend/src/validation.ts`                  | Input checks shared by the routes                                     |
| `backend/src/accounts.ts`, `sessions.ts`     | Accounts, one-time sign-in links and sessions                         |
| `backend/src/tokens.ts`, `cookies.ts`        | Random tokens and their hashes; the session cookie                    |
| `backend/src/permissions.ts`                 | Roles and what each may do (`can(role, permission)`)                  |
| `backend/src/rate-limit.ts`                  | In-memory rate limits                                                 |
| `backend/src/emails.ts`                      | Email texts; in development they go to the dev mailbox                |
| `backend/src/catalog.ts`                     | Courses, semesters and offerings; the default semester                |
| `backend/src/notes.ts`, `votes.ts`           | Study notes and upvotes                                               |
| `backend/src/files.ts`                       | PDF check, file names, stored files and pending uploads               |
| `backend/src/overviews.ts`, `ratings.ts`     | Course overview sections and difficulty ratings                       |
| `backend/src/qa.ts`                          | FAQ and discussion: questions, answers and replies                    |
| `backend/src/ranking.ts`, `audit.ts`         | Sorting by votes or date; audit log rows                              |
| `backend/src/people.ts`, `follows.ts`        | Author names and profile IDs; followed courses                        |
| `backend/src/content.ts`, `text.ts`          | All visible posts in one read; excerpts and accent folding            |
| `backend/src/activity.ts`, `contributors.ts` | Home activity; points and the Top Contributors ranking                |
| `backend/src/profiles.ts`, `search.ts`       | Public and own profiles; search                                       |
| `backend/src/moderation.ts`, `reported.ts`   | Reports, hiding and the moderation queue; posts the viewer reported   |
| `backend/src/admin.ts`, `catalog-admin.ts`   | Accounts, roles, the audit log pages; catalog and overview editing    |
| `backend/src/clock.ts`, `demo-seed.ts`       | The current time (replaceable in tests); fictional demo data          |
| `backend/tests/`                             | Vitest tests against an in-memory database                            |
| `backend/scripts/`                           | `grant-role.ts` (`npm run admin:grant`); `copy-from-mysql.ts`;        |
|                                              | `syllabi/` (the syllabus import, section 6)                           |
|                                              | (`npm run db:copy`)                                                   |
| `backend/scripts/mysql/`, `backend/mysql/`   | Development tools for the local MySQL copy: the team schema, the      |
|                                              | FENSpace migrations and the scripts that apply them (section 6)       |
| `backend/data/`                              | The SQLite file and uploads. Git-ignored: it holds the team's catalog |
|                                              | and accounts                                                          |

## 3. Backend

**Order of middleware** (`app.ts`): request logging (not in tests), `express.json()` with a
100 KB limit, the origin check, loading the signed-in account, the routers, then a JSON 404 and
an error handler. Unknown errors are logged and answered with a generic 500 message, so stack
traces never reach the browser.

**Permissions are checked in middleware on every route.** `requireViewer` answers 401 without an
active session. `requirePermission("…")` also answers 403 when the role lacks the permission.
Ownership (only the author edits a note, only the asker accepts an answer) is checked in the
route, against the database, never against what the browser sends. [api.md](api.md) lists who
may call each route.

**Input checks.** Every body field and parameter is checked on the server: text is trimmed and
length-checked, IDs must be whole numbers, and choices must be one of the allowed values.
Failures answer 400 with `{ error, fields }`, which the forms show next to each field.

**Database** (D-43). SQLite through better-sqlite3. Tables and columns keep the team's MySQL
names. `database.ts` creates them with the column rules the course teaches (INTEGER, TEXT,
PRIMARY KEY, AUTOINCREMENT, NOT NULL):

> faculties, majors, courses, major_courses, professors, semesters, course_offerings,
> course_overviews, students, notes, note_likes, questions, question_likes, answers,
> answer_likes, replies, reply_likes, difficulty_ratings, course_follows, reports, audit_log,
> auth_links, sessions, dev_mailbox, pending_uploads

- SQL always uses `?` placeholders.
- Joins, `ORDER BY`, `LIMIT`, `LIKE` and `COUNT` aren't taught. Code reads whole tables or rows
  by ID and combines them with `filter`, `map` and `sort` (D-44). The data is small enough for
  this.
- Uniqueness ("one vote per student and note") and links between tables are checked in code
  before inserting. This is safe because better-sqlite3 runs one statement at a time.
- Dates are ISO 8601 text and JSON is stored as text.

**Settings** are in `backend/.env` (copy `backend/.env.example`). Nothing in it is a secret.

| Setting                          | Default                 | Meaning                                                  |
| -------------------------------- | ----------------------- | -------------------------------------------------------- |
| `FENSPACE_ENV`                   | `development`           | `development`, `test` or `production` (refused for now)  |
| `PORT`                           | `3001`                  | API port                                                 |
| `FENSPACE_DB_FILE`               | `data/fenspace.db`      | SQLite file; `:memory:` for a throwaway database         |
| `FENSPACE_UPLOADS_DIR`           | `data/uploads`          | Folder for uploaded files (git-ignored, never served     |
|                                  |                         | directly; files go out through the notes routes)         |
| `FENSPACE_ALLOWED_EMAIL_DOMAINS` | `student.ius.edu.ba`    | Comma-separated email domains that may register          |
| `FENSPACE_APP_URL`               | `http://localhost:5173` | Site address, used in emailed links and the origin check |
| `FENSPACE_SEED`                  | `none`                  | `demo` adds fictional programs, accounts, courses and    |
|                                  |                         | semesters to an empty database                           |

## 4. Frontend

- **Routes** are defined once in `main.tsx` with React Router. Addresses use only path
  parameters, read with `useParams()` (R3 11). Examples: `/courses/:courseId/notes/:offeringId/weeks/:week`,
  `/search/:query`, `/admin/audit/:page`. Signed-in pages are wrapped in a layout that sends
  visitors without a session to `/login` and brings them back afterwards. This is only for
  convenience: the API is the protection.
- **Data** is loaded with `useApiData(path)` (loading, error and data states) and changed with the
  helpers in `api.ts`. After a change, most pages load the data again rather than guessing the
  new state. Errors show the API's message. 403 and 404 have their own empty states
  (`LoadProblem`), and a lost session sends the visitor to `/login`.
- **Remembered choices** (sort order, filters, the page to return to after sign-in) are kept in
  `sessionStorage`. The theme is kept in `localStorage`. The frontend never reads `process.env`.
- **Forms open in place.** Dialogs and `prompt()` aren't covered by the course, so editing,
  reporting and every moderator action open a small form inside the page. Removing something
  asks with `confirm()`.
- **Layout without flexbox, grid or media queries** (D-44). Boxes are block and inline-block
  elements with percentages, `max-width` and `calc()`. Columns that should stack on phones use
  `width: calc((480px - 100%) * 999)` style rules, so they switch at a width without a media
  query. Long words and links that can't wrap get `overflow: auto`.
- **CSS Modules** keep page styles apart. They rename classes, so a module selector can't target a
  global class such as `badge`. Spacing between inline elements comes from spaces in the markup.
- **Themes and icons** (D-46). Light and Dark, set with `data-theme` on `<html>`. Colors are CSS
  variables in `global.css`. Icons are Lucide SVG files (ISC license) shown with `<img>`, each in
  a light (`name.svg`, `stroke="#22301a"`) and a dark (`name-dark.svg`, `stroke="#f0f3ea"`)
  file in `frontend/public/icons/`. To add one, copy its SVG from lucide.dev and save both files
  with the license comment; `<Icon name="…" />` then shows the right one for the theme.

## 5. Accounts, sessions and roles (D-47)

**Eligibility.** Only addresses on the exact domain `student.ius.edu.ba` may register
(`FENSPACE_ALLOWED_EMAIL_DOMAINS`, no subdomains). Addresses with a `+tag` are refused, because
they deliver to the same mailbox and would allow several accounts and votes per person. Students
from every IUS faculty may join.

**Passwordless sign-in.**

```
/register or /login ──► POST /api/auth/register or /login
  check the address ─ 5 links per address per 15 minutes
  registering, or the address has an account ──► email a one-time link
  logging in without an account ───────────────► email "create an account" instead
link /verify/:token ─► page checks it (POST /check-link) ─► "Continue" ─► POST /verify
  link used up ─► account created (first time only) ─► session cookie ─► back to the page
```

- **No account exists until the email is confirmed**, so nobody can claim another student's
  address.
- **Responses never reveal whether an address has an account.** Both forms always lead to "Check
  your inbox".
- **The "Continue" click** stops email security scanners from using up one-time links when they
  open them.
- **Links** are 256-bit random tokens from `node:crypto`, stored only as SHA-256 hashes. They work
  once, expire after 15 minutes, and a new link replaces older ones.
- **Sessions** are rows in SQLite, valid for 30 days. The cookie `fenspace_session` is HttpOnly,
  SameSite=Lax, limited to `/api`, and Secure over HTTPS. Logging out deletes the row. Suspending
  an account ends its sessions at once.
- **Cross-site requests:** a request that changes data and carries another `Origin` gets 403.
- **Development:** emails are rows in `dev_mailbox`, shown at `/dev/mailbox`. With
  `FENSPACE_SEED=demo`, the fictional accounts `demo.student`, `demo.business`, `demo.moderator`
  and `demo.admin` (on the student domain) exist for testing.

**Roles.** `student`, `moderator` and `admin`. All checks go through `can(role, permission)` in
`permissions.ts`:

| Role      | Permissions                                                                        |
| --------- | ---------------------------------------------------------------------------------- |
| Student   | `content:create`, `content:vote`, `content:report`, `rating:submit`                |
| Moderator | Everything a student has, plus `moderation:review`, `moderation:act`, `faq:manage` |
| Admin     | Everything a moderator has, plus `catalog:manage`, `roles:manage`, `audit:read`    |

Registration always creates students. Admins give or take the moderator role on the site. Admin
rights come only from the server command `npm run admin:grant` in `backend/` (D-41), which writes
an audit entry. Nobody changes their own role or status, and admins can't change other admins.
Unknown role values count as `student` (fail closed).

## 6. Catalog data and the team database

The team's MySQL dump is the source of the catalog. It reaches SQLite through development tools
in `backend/`. None of them is part of the running app:

```
team dump (.sql) ─► npm run db:create-dev ─► local MySQL copy fenspace_dev (+ migrations 0001-0003)
                                                   │
                                                   ▼
                    npm run db:copy ─► backend/data/fenspace.db (SQLite, used by the app)
```

- Every script reads `FENSPACE_DATABASE_URL` from `.env.local` in the repository root and refuses
  databases whose name doesn't end in `_dev` (`db:migrate` and `db:rollback` also accept `_test`,
  or any database with `--yes`).
- `db:copy` refuses a SQLite file that already has data. `--replace` empties the file first,
  which also throws away everything added since the last copy (accounts, notes, overviews and the
  imported syllabus data). Back the file up before using it.
- Course overviews and missing professors can also come from the university's public syllabus
  pages (D-51, D-53). `npm run syllabi:fetch` saves the pages into `backend/data/syllabi/`
  (git-ignored, 10 seconds between requests; the Fall 2026/27 pages are already saved).
  `npm run syllabi:import` is a dry run that writes a report; `-- --write` imports after saving a
  dated backup of the SQLite file. It never changes a professor already set, and keeps overviews
  that differ unless `--replace` is given.
- The team database `web` is never touched. Whether its catalog should get FENSpace's additions
  (semester dates, offerings, professors, overviews) is an open decision.

Full guide: [integration/mysql.md](integration/mysql.md).

## 7. Features

Each feature keeps the rules of its original decision. The rebuild decisions say what changed.

**Courses and Study Notes** (D-15 to D-19, D-48)

- Notes belong to a course offering (course and semester) and one of its teaching weeks. The
  number of weeks is semester data. The default semester is the one running today, otherwise the
  latest one.
- Each week card shows the top note: most votes, then newest, then lowest ID.
- Notes are PDF uploads. The file is sent as the raw body of `POST /api/uploads`, checked for the
  PDF signature, and stored under a random name. It becomes a note with `POST /api/notes` within
  one hour. Limits: 20 MB per file, 20 files and 10 notes per student per hour.
- Files go out only through `GET /api/notes/:id/file` to signed-in users, with
  `Cache-Control: private, no-store` and `nosniff`. There are no public file URLs.
- One vote per student and note, set as a state (on or off), so retries are harmless. Totals are
  counted on the server. Students can't vote for their own notes.
- Authors edit or remove their own notes. Removing deletes the file. A hidden note keeps its file,
  which moderators can still open.

**Course overview and Q&A** (D-21 to D-26, D-49)

- Each course has Overview, FAQ and Discussion tabs per semester, an Ask page and a page per
  question.
- The overview shows sections from `course_overviews` (assessment, attendance, resources,
  advice). Each section says whether it is official or from students. Admins edit them.
- Difficulty: one 1–5 rating per student and semester, only once the semester has started and an
  instructor is listed. Averages appear from 5 ratings.
- Moderators add FAQ entries and move discussion questions into the FAQ. Students answer and
  vote.
- Discussion: Latest, Most votes or Unanswered, 10 per page. Answers, one level of replies,
  votes on all three. Only the asker accepts an answer.
- Authors edit and remove their own posts. A removed answer with replies stays as a placeholder.
- 30 discussion posts per student per hour. Moderators can lock a discussion, with a reason.

**Home, following, Top Contributors, profiles and search** (D-39, D-40, D-50)

- Home lists the followed courses, Recent activity (others' posts in followed courses, 12 newest)
  and For you (answers to your questions, replies to your answers, your accepted answers, 8
  newest). Activity is worked out on each visit, never stored. "New" compares with
  `students.activity_seen_at`, which only moves forward.
- Top Contributors: points are counted in JS on each request, for this semester or all time.
- Profiles are addressed by a random 16-character public ID, never the account number. Emails are
  never shown. A student's own profile lists their posts that moderators hid, with the reason.
- Search covers courses, notes and Q&A: 2 to 100 characters, up to 6 words that must all appear,
  case and accents ignored, 20 results per group.

**Reports, moderation and admin** (D-41, D-51)

- Students report other students' visible posts with a reason and optional details: one open
  report per student and post, 10 reports per hour. **Nothing is hidden automatically.**
- The moderation queue groups reports by post and never names the reporter. Moderators hide,
  restore or dismiss, always with a reason. A hidden answer disappears together with its replies.
- Admins search accounts (they are the only role that sees emails), give or take the moderator
  role, suspend, reactivate and correct display names.
- The audit log is append-only: moderation, roles, suspensions, renames and catalog edits, with
  actor, target, reason and details. 25 entries per page.
- Catalog tools change only FENSpace's own data: semester dates and weeks, offerings and their
  professor, and course overviews. When a semester gets fewer weeks, the notes of the dropped
  weeks are kept but left out everywhere until the weeks come back.

## 8. Security

In place now:

- Permission and ownership checks in middleware and routes, on the server, for every route.
- Input checks on the server for every field; `?` placeholders in all SQL.
- Hashed one-time sign-in tokens, revocable sessions, an HttpOnly SameSite cookie limited to
  `/api`, and a same-origin check on requests that change data.
- Responses that don't reveal whether an account exists.
- Rate limits on sign-in links, uploads, notes, Q&A posts and reports.
- Uploads: size limits, a PDF content check, random storage names, sanitized download names, and
  files served only through an authorized route with `nosniff`.
- User text is rendered as text by React. Emails are plain text.
- An append-only audit log for moderator and admin actions, each with a required reason (catalog
  edits excepted). Admin rights only from the server command.
- No secrets in the repository. Demo data is fictional, and `backend/data/` is git-ignored.

Planned for hardening:

- An email service, so the API can run with `FENSPACE_ENV=production`.
- One origin in production: a reverse proxy (D-03) that serves `frontend/dist/` and forwards
  `/api`, with HTTPS, HSTS and a body-size limit.
- Security headers. The Next.js app sent `nosniff`, `Referrer-Policy`, `X-Frame-Options` and
  `Permissions-Policy` and hid `X-Powered-By`. The Express API sets `nosniff` only on files and
  still sends `X-Powered-By: Express`. Page headers would come from the reverse proxy.
- A Content-Security-Policy. The Inter font loads from Google Fonts (D-46), so the policy has to
  allow it.
- Rate limits are kept in memory, which is enough for one process. A restart resets them.
- Regular backups of `backend/data/` (the SQLite file and the uploads together), malware scanning
  of uploads, a dependency audit, and a privacy and retention review.

## 9. Checks and rules for new code

| Command                            | What it does                                                       |
| ---------------------------------- | ------------------------------------------------------------------ |
| `npm run check` in `backend/`      | `tsc --noEmit` and the Vitest tests (in-memory database)           |
| `npm run check` in `frontend/`     | `tsc --noEmit` and a production build                              |
| `npm run test:e2e` in `frontend/`  | Playwright, desktop and phone. Starts its own API (port 3101,      |
|                                    | in-memory database with the demo seed, uploads in the system temp  |
|                                    | folder) and Vite server (port 5174). A setup project signs in the  |
|                                    | demo moderator and admin once. First run: `npx playwright install` |
|                                    | `chromium`                                                         |
| `npm run format:check` in the root | Prettier for the whole repository (`npm run format` fixes it)      |
| `npm run check` in the root        | Formatting, then both folders' checks                              |

Vitest and Playwright are development-only tools (D-45). CI (`.github/workflows/ci.yml`) runs all
of the above on every push to `main` and on pull requests.

Rules for new code:

- Use only what [course-technologies.md](course-technologies.md) marks Taught or Shown. Where it
  has gaps, follow D-44 and record any new step beyond the list in [decisions.md](decisions.md).
- In practice, none of these appear in `frontend/src` or `backend/src`. Search for them before
  finishing:
  - **JavaScript and TypeScript:** spread `...`, classes, `for...of`, `while`, `instanceof`,
    `Promise.all`, `useRef`, `useMemo`, `useReducer`, `classList`, `URLSearchParams`,
    `findIndex`, `every()`, `parseInt`, `keyof`, `ReturnType`, `<dialog>` and `prompt()`.
  - **SQL:** joins, `ORDER BY`, `LIMIT`, `LIKE` and `COUNT`.
  - **CSS:** flexbox, grid, media queries, `gap`, `float`, `transition` and `opacity`.
- Allowed and used: `for...in`, `forEach`, `find`, `filter`, `map`, `sort`, `?.`, `??`,
  `confirm()`, `sessionStorage`, `localStorage`, `Number.isInteger`, and the utility types
  `Omit`, `Partial`, `Pick` and `Record`.
- Tests and development scripts are tools, not the app. They may use more (for example
  `ReturnType` in tests).

## 10. Milestones

| #   | Milestone                                                                                 | Status                                              |
| --- | ----------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 0   | Discovery: database, identity, storage                                                    | Database mapped (2026-12-14); identity, email open  |
| 1   | Foundation: layout, public pages, sign-in, route protection, tests, CI                    | **Done**, rebuilt on the course technologies (D-47) |
| 2   | Study Notes: course directory, weekly cards, PDF upload and preview, voting               | **Done**, rebuilt (D-48)                            |
| 3   | Course Q&A: overview, difficulty ratings, FAQ, discussion, accepted answers               | **Done**, rebuilt (D-49)                            |
| 4   | Profiles, following, activity, search, reports and moderation, admin tools                | **Done**, rebuilt (D-50, D-51)                      |
| 5   | Hardening: email service, production setup, security headers, backups, deployment runbook | Planned                                             |
| 6   | Pilot with a small student group, then a production readiness review                      | Planned                                             |

The rebuild itself (phases 0 to 7) is recorded in [overhaul.md](overhaul.md). The Next.js app it
replaced is in the git history (commit `b4ad760`, branch `milestone-4`).
