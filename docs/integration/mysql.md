# MySQL integration

**For:** FENSpace developers and whoever looks after the team database.
**Status:** the team's MySQL database is the source of the course catalog. The app stores
everything in SQLite and never connects to MySQL (D-43). The team database `web` is unchanged.
Decisions: D-27 to D-31, D-43 and D-52 in [decisions.md](../decisions.md).

The team's MySQL 8 database (`fenspace_database.sql`, dump of 2026-12-07) holds faculties,
majors, courses, professors and semesters. Development tools in `backend/` turn the dump into a
local MySQL copy with FENSpace's additions, then copy it into the SQLite file the app uses:

```
team dump (.sql) ─► npm run db:create-dev ─► fenspace_dev (MySQL, + migrations 0001-0003)
                                                   │
                                                   ▼
                    npm run db:copy ─► backend/data/fenspace.db (SQLite, used by the app)
```

None of these tools is part of the running app. They are development tools, like the tests.

## 1. Copy the catalog into the app

You need MySQL 8.0.19 or newer running locally (the dump came from 8.0.46) and the dump file.

1. Put your MySQL login in `.env.local` in the repository root (git-ignored; see
   [`.env.example`](../../.env.example)):

   ```ini
   FENSPACE_DATABASE_URL=mysql://USER:PASSWORD@localhost:3306/fenspace_dev
   ```

   If the password contains `@ : / # ? %`, write them as `%40 %3A %2F %23 %3F %25`.

2. Create the local copy (a new database `fenspace_dev`; `web` is not touched) and apply the
   FENSpace migrations to it:

   ```bash
   cd backend
   npm run db:create-dev -- "path/to/fenspace_database.sql"
   ```

   Add `--replace` to throw away an existing `fenspace_dev` and start again.

3. Copy it into SQLite:

   ```bash
   npm run db:copy
   ```

   This refuses a SQLite file that already has data, and any database whose name doesn't end in
   `_dev`. `npm run db:copy -- --replace` empties the SQLite tables first. **That throws away
   everything stored since the last copy:** accounts, notes, Q&A, catalog edits and the imported
   syllabus data (D-51). Back up `backend/data/` before using it.

4. Start the backend and frontend (see the [README](../../README.md)), then register with any
   address on `@student.ius.edu.ba`. Emails aren't sent in development: open the link from
   http://localhost:5173/dev/mailbox. To make yourself an admin, run
   `npm run admin:grant -- --email your.name@student.ius.edu.ba --reason "First admin"` in
   `backend/`.

## 2. What the copy reads

SQLite keeps the MySQL table and column names (D-43). `db:copy` lists the columns it copies in
`backend/scripts/copy-from-mysql.ts` (`COLUMNS`).

| Table                                                 | Used for                                                                                                                                                       |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `faculties`, `majors`, `major_courses`                | Faculties and study programs (registration form, course filter). SQLite gives `major_courses` its own ID column.                                               |
| `courses`                                             | Course directory (code, name). There is no description column.                                                                                                 |
| `professors`                                          | Instructors (shown as first + last name)                                                                                                                       |
| `semesters`                                           | Semesters. Added by 0001: `starts_on`, `ends_on`, `week_count`                                                                                                 |
| `course_offerings`                                    | A course in one semester with one professor. Two professors in one semester = two rows.                                                                        |
| `course_overviews`                                    | The semester overview on the Q&A tab (section 4)                                                                                                               |
| `students`                                            | Accounts. Added by 0001 and 0003: `role`, `status`, `year_of_study`, `email_verified_at`, `public_id`, `activity_seen_at`. Sign-in is by emailed link only.    |
| `notes`, `note_likes`                                 | Study notes and their upvotes                                                                                                                                  |
| `questions`, `answers`, `replies` and their `*_likes` | FAQ entries, discussion questions, answers, replies and upvotes                                                                                                |
| `difficulty_ratings`                                  | One 1–5 score per student and offering                                                                                                                         |
| `course_follows`, `reports`, `audit_log`              | Followed courses, reports about content, the log of moderator and admin actions. SQLite gives `course_follows` its own ID column and leaves out `open_marker`. |

Teaching weeks are not rows: an offering has weeks 1 to `week_count` of its semester. Sign-in
links, sessions, the dev mailbox and pending uploads exist only in SQLite.

The migrations are in `backend/mysql/migrations/`:
[`0001_fenspace_integration.sql`](../../backend/mysql/migrations/0001_fenspace_integration.sql)
(schema), [`0002_seed_fall_2026_offerings.sql`](../../backend/mysql/migrations/0002_seed_fall_2026_offerings.sql)
(one Fall 2026/2027 offering per course, without professor) and
[`0003_profiles_following_moderation.sql`](../../backend/mysql/migrations/0003_profiles_following_moderation.sql)
(profiles, following, Home activity, reports, locks, audit log). Each has a `.down.sql` that
undoes it. [`backend/mysql/base-schema.sql`](../../backend/mysql/base-schema.sql) is the original
schema without data.

## 3. Keeping the catalog up to date

Once the catalog is in SQLite, it is changed there:

- **On the site** (admins, `/admin/catalog`): semester dates and teaching weeks, offerings and
  their professor, and course overviews.
- **From the syllabus pages** (`backend/`): `npm run syllabi:fetch` saves the public syllabus
  pages, then `npm run syllabi:import -- --write` fills in course overviews and missing
  professors of one semester (D-53). Without `--write` it only writes a report to
  `backend/data/syllabi/report.json`.
- **New courses, professors, faculties or majors** have no tool yet (open decision). Changes made
  in MySQL reach the app only with `db:copy -- --replace`, which also empties the SQLite file.

Defaults from migration 0001: Fall 1 Oct – 31 Jan (15 weeks), Spring 16 Feb – 30 Jun (14 weeks).
Correct them on `/admin/catalog` from the official calendar. The "current" semester shown first
on a course page is the one whose dates include today.

## 4. Course overview format

`course_overviews.sections` is a JSON array, stored as text in SQLite. Each section says where its
information comes from (`"official"`, such as the syllabus, or `"student"`):

```json
[
  {
    "kind": "assessment",
    "source": "official",
    "sourceNote": "Course syllabus, Fall 2026/27",
    "items": [
      { "component": "Midterm", "weightPercent": 30 },
      { "component": "Final exam", "weightPercent": 50 }
    ]
  },
  { "kind": "attendance", "source": "official", "sourceNote": "Syllabus", "text": "..." },
  {
    "kind": "resources",
    "source": "student",
    "sourceNote": "Students, Fall 2025/26",
    "items": ["..."]
  },
  { "kind": "advice", "source": "student", "sourceNote": "Students, Fall 2025/26", "text": "..." }
]
```

Sections that don't match this format aren't shown, so one bad row can't break a page. Admins
edit overviews on the site, which writes this format.

## 5. Applying the changes to the team database `web`

The app doesn't need this: it never reads `web`. Only if the team wants FENSpace's schema changes
in `web` itself, and only after the team agrees. MySQL can't undo schema changes automatically,
so back up first:

```bash
mysqldump -u root -p --routines --single-transaction web > web-backup.sql
```

Then point `FENSPACE_DATABASE_URL` at `web` and run `npm run db:migrate -- --yes` in `backend/`.
The scripts refuse any database whose name doesn't end in `_dev` or `_test` unless you pass
`--yes`. To undo the latest migration: `npm run db:rollback -- --yes` (once per migration, newest
first). Undoing 0003 deletes follows, reports, the audit log and the profile IDs. Undoing 0001
deletes everything stored in the new tables and columns. It stops if a student has no
`password_hash` or a question has no `note_id`, because the original columns didn't allow that.

## 6. Tests

`backend/tests/database.test.ts` checks how `db:copy` converts MySQL values (dates, JSON, empty
values). The MySQL test suite of the Next.js app (`npm run test:db`), which checked that the
migrations roll back to the original schema, was removed with that app (D-52). It is in the git
history (commit `b4ad760`).

## 7. Observations about the data

- Some courses appear more than once with different code suffixes, e.g. _Materials Science_ as
  `ENS205`, `ENS205-3` and `ENS205-6`. They are separate courses for the site.
- `courses` has no description and `professors` no title, so neither is shown.
- All 8 majors belong to FENS. Students of other faculties can't pick their program until their
  majors are added.
