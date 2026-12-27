# FENSpace

A student-made academic companion for IUS students, focused on courses of the Faculty of
Engineering and Natural Sciences (FENS):

- **Weekly study notes**, ranked by student votes.
- **Course Q&A**: course overviews, difficulty ratings, curated FAQs and open discussion.

FENSpace is an independent student project, not an official IUS service.

> **Status:** milestones 1 to 4 are done. They cover sign-up and sign-in, the course directory,
> weekly Study Notes, Course Q&A, Home with followed courses, Top Contributors, profiles, search,
> reports and moderation, and the admin tools. FENSpace is built only with the technologies taught
> in the web development course (D-42): a Vite + React frontend and an Express + SQLite API.
> Next: hardening (email service, production setup).

## Quick start

You need Node.js 24 or newer, and npm. Install each folder's packages once:

```bash
cd backend && npm install
cd ../frontend && npm install
```

### With fictional demo data

Create `backend/.env` with these two lines. They keep the demo data in a separate file:

```ini
FENSPACE_DB_FILE=data/demo.db
FENSPACE_SEED=demo
```

Then start both parts, in two terminals:

```bash
cd backend && npm run dev    # API on http://localhost:3001/api, restarts on save
cd frontend && npm run dev   # site on http://localhost:5173
```

Open http://localhost:5173. The demo seed adds fictional programs, courses and the accounts
`demo.student`, `demo.business`, `demo.moderator` and `demo.admin` @student.ius.edu.ba.

### With the team's course catalog

With MySQL 8 and the team's dump file, put your MySQL login in `.env.local` in the repository
root (see [`.env.example`](.env.example)). Then build the local copy and move it into SQLite:

```bash
cd backend
npm run db:create-dev -- "path/to/fenspace_database.sql"   # local MySQL copy fenspace_dev
npm run db:copy                                             # into backend/data/fenspace.db
```

Leave `FENSPACE_DB_FILE` and `FENSPACE_SEED` out of `backend/.env` (or delete the file), and start
both parts as above. Full guide: [docs/integration/mysql.md](docs/integration/mysql.md). The team
database `web` is never touched.

### Signing in during development

No emails are sent. Register with any made-up address on the student domain, e.g.
`test.user@student.ius.edu.ba`, or log in with a demo account. Then open the **dev mailbox** at
http://localhost:5173/dev/mailbox and press **Open link**. A link works once and expires after 15
minutes.

To make an account an admin (it must exist first):

```bash
cd backend
npm run admin:grant -- --email name.surname@student.ius.edu.ba --reason "First admin"
```

`--role moderator` or `--role student` give other roles. The change is written to the audit log.

## Scripts

| Where       | Command                  | What it does                                                     |
| ----------- | ------------------------ | ---------------------------------------------------------------- |
| `backend/`  | `npm run dev`            | API with restart on save (nodemon)                               |
| `backend/`  | `npm start`              | API without restarts                                             |
| `backend/`  | `npm run check`          | Type check and the Vitest tests                                  |
| `backend/`  | `npm run admin:grant`    | Gives an account a role (the only way to make an admin)          |
| `backend/`  | `npm run db:create-dev`  | Creates the local MySQL copy `fenspace_dev` from the team dump   |
| `backend/`  | `npm run db:copy`        | Copies `fenspace_dev` into SQLite (`-- --replace` empties it)    |
| `backend/`  | `npm run db:migrate`     | Applies pending MySQL migrations (`db:rollback` undoes the last) |
| `backend/`  | `npm run syllabi:fetch`  | Saves the public syllabus pages of our courses (`-- --dry-run`)  |
| `backend/`  | `npm run syllabi:import` | Copies syllabus facts into SQLite (dry run; `-- --write` saves)  |
| `frontend/` | `npm run dev`            | Site with hot reload                                             |
| `frontend/` | `npm run check`          | Type check and production build                                  |
| `frontend/` | `npm run test:e2e`       | End-to-end tests (first run: `npx playwright install chromium`)  |
| root        | `npm run format`         | Prettier for the whole repository (`format:check` only checks)   |
| root        | `npm run check`          | Formatting, then both folders' checks                            |

## Configuration

- The API's settings are in `backend/.env`, documented in
  [`backend/.env.example`](backend/.env.example). None of them is a secret.
- The MySQL tools read `FENSPACE_DATABASE_URL` from `.env.local` in the repository root. It holds
  your MySQL password: it is git-ignored, never commit it.
- The frontend has no settings. In development, Vite forwards `/api` to port 3001.
- `backend/data/` (the SQLite file and uploaded PDFs) is git-ignored, because it holds the team's
  catalog and student accounts.

## Documentation

- [Product brief](docs/PROJECT_CONTEXT.md): requirements and scope (primary reference)
- [Architecture](docs/architecture.md): how the app is built, security, checks, rules for new code
- [API](docs/api.md): every route, who may call it, cURL examples
- [Course technologies](docs/course-technologies.md): what the course covers, and so what the app
  may use
- [Decision log](docs/decisions.md): decisions and open questions
- [Rebuild record](docs/overhaul.md): the move from Next.js to the course technologies
- [MySQL integration](docs/integration/mysql.md), [entity mapping](docs/integration/entity-mapping.md)
  and the [database discovery checklist](docs/integration/discovery-checklist.md)

Dependencies are pinned to exact versions that were published at least two weeks before they
were added.
