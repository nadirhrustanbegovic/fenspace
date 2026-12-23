# MySQL integration

**For:** FENSpace developers and whoever looks after the team database.
**Status:** working against a local copy (`fenspace_dev`). The team database `web` is unchanged.
Decisions: D-27 to D-35, D-40 and D-41 in [decisions.md](../decisions.md).

FENSpace reads and writes the team's MySQL 8 database (`fenspace_database.sql`, dump of
2026-12-07) through the `mysql` data adapter in `src/server/adapters/mysql`. The UI and the
services didn't change: they still talk to the same ports as with mock data.

## 1. Run the site on your PC with MySQL

You need MySQL 8.0.19 or newer running locally (the dump came from 8.0.46) and the dump file.

1. Copy the settings into `.env.local` (git-ignored) and put your MySQL login in both URLs:

   ```ini
   FENSPACE_DATA_ADAPTER=mysql
   FENSPACE_FILE_STORAGE=local
   FENSPACE_FILE_STORAGE_DIR=./storage
   FENSPACE_DATABASE_URL=mysql://USER:PASSWORD@localhost:3306/fenspace_dev
   FENSPACE_TEST_DATABASE_URL=mysql://USER:PASSWORD@localhost:3306/fenspace_test
   ```

   If the password contains `@ : / # ? %`, write them as `%40 %3A %2F %23 %3F %25`.

2. Create the local copy (a new database `fenspace_dev`; `web` is not touched) and apply the
   FENSpace migrations to it:

   ```bash
   npm run db:create-dev -- "path/to/fenspace_database.sql"
   ```

   Add `--replace` to throw away an existing `fenspace_dev` and start again.

3. Start the site with `npm run dev` and register with any address on `@student.ius.edu.ba`.
   Emails aren't sent in development: open the link from http://localhost:3000/dev/mailbox.
   Your account is a new row in `students`.

To make yourself an administrator, register first, then run the server command (it also writes an
audit log entry):

```bash
npm run admin:grant -- --email your.name@student.ius.edu.ba --reason "First administrator"
```

`--role moderator` or `--role student` give other roles; a database whose name doesn't end in
`_dev` or `_test` also needs `--yes`. Admins then give or take the moderator role on the site
(`/admin/users`); admin rights can only be given with this command (D-41).

Remove the database lines from `.env.local` to go back to fictional mock data.

## 2. How the site uses the tables

| Table                                                      | Used for                                                                                                                                                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `faculties`, `majors`, `major_courses`                     | Faculties, study programs (registration form, course filter)                                                                                                                                                                |
| `courses`                                                  | Course directory (code, name). There is no description column.                                                                                                                                                              |
| `professors`                                               | Instructors (shown as first + last name)                                                                                                                                                                                    |
| `semesters`                                                | Semesters. New: `starts_on`, `ends_on`, `week_count`                                                                                                                                                                        |
| `course_offerings`                                         | A course in one semester with one professor. Two professors in one semester = two rows.                                                                                                                                     |
| `students`                                                 | Accounts. New: `role`, `status`, `year_of_study`, `email_verified_at`; `public_id` (random ID for profile URLs) and `activity_seen_at` (0003). `password_hash` is now optional and stays empty: sign-in is by emailed link. |
| `notes`                                                    | Study notes. New: `week_number`, `file_name`, `file_size`, `visibility`, `updated_at`. `file_path` holds the private storage key, `file_type` the MIME type.                                                                |
| `note_likes`                                               | Note upvotes. New unique key: one like per student and note.                                                                                                                                                                |
| `questions`                                                | FAQ entries and discussion questions of a course. `question` is the title. New: `course_id`, `offering_id`, `kind`, `details`, accepted answer, promotion, visibility. `note_id` is now optional.                           |
| `answers`                                                  | Answers. New: `offering_id`, `visibility`, `updated_at`. The author foreign key now points at `students` (it pointed at `questions.student_id` by mistake).                                                                 |
| `replies`, `question_likes`, `answer_likes`, `reply_likes` | New: replies to answers and upvotes on Q&A content                                                                                                                                                                          |
| `difficulty_ratings`                                       | New: one 1–5 score per student, offering and professor. Only totals are shown, and only from 5 ratings.                                                                                                                     |
| `course_overviews`                                         | New: the semester overview on the Q&A tab (see section 5)                                                                                                                                                                   |
| `course_follows`, `reports`, `audit_log`                   | New (0003): followed courses, reports about content, the append-only log of moderator and admin actions                                                                                                                     |
| `fenspace_migrations`                                      | New: which migrations have run                                                                                                                                                                                              |

Teaching weeks are not rows: an offering has weeks 1 to `week_count` of its semester.

The exact changes are in [`db/migrations/0001_fenspace_integration.sql`](../../db/migrations/0001_fenspace_integration.sql)
(schema) and [`0002_seed_fall_2026_offerings.sql`](../../db/migrations/0002_seed_fall_2026_offerings.sql)
(one Fall 2026/2027 offering per course, without professor) and
[`0003_profiles_following_moderation.sql`](../../db/migrations/0003_profiles_following_moderation.sql)
(profiles, following, Home activity, reports, locks, audit log). Each has a `.down.sql` that undoes it.
[`db/base-schema.sql`](../../db/base-schema.sql) is the original schema without data.

## 3. Keeping the catalog up to date

The site changes only FENSpace's own catalog data, from `/admin/catalog` (admins): semester dates
and weeks, offerings and their professor, and course overviews. Courses, professors, faculties
and majors are edited directly in the tables. Direct edits appear within a minute (the
catalog is cached for 60 seconds).

- **Assign a professor** to an offering (needed before students can rate its difficulty):
  `UPDATE course_offerings SET professor_id = 12 WHERE offering_id = 345;`
- **Second professor** in the same semester: insert another `course_offerings` row.
- **Course not taught this semester:** delete its Fall 2026/2027 offering if nothing refers to it yet.
- **Semester dates and weeks:** the migration filled in Fall 1 Oct – 31 Jan (15 weeks), Spring
  16 Feb – 30 Jun (14 weeks). Correct them from the official calendar:
  `UPDATE semesters SET starts_on = '2026-09-28', ends_on = '2027-01-22', week_count = 15 WHERE semester_id = 1;`
  Semesters added without dates get the same defaults. The "current" semester shown first on a
  course page is the one whose dates include today.

## 4. Applying the changes to the team database `web`

Only after the team agrees. MySQL can't undo schema changes automatically, so back up first.

```bash
mysqldump -u root -p --routines --single-transaction web > web-backup-2026-12-14.sql
```

Then point `FENSPACE_DATABASE_URL` at `web` and run `npm run db:migrate -- --yes`. The scripts
refuse any database whose name doesn't end in `_dev` or `_test` unless you pass `--yes`.

To undo the latest migration: `npm run db:rollback -- --yes` (once per migration, newest first). Undoing 0003 deletes follows,
reports, the audit log and the profile IDs. Undoing
0001 deletes everything stored in the new tables and columns. It stops if a student has no
`password_hash` or a question has no `note_id`, because the original columns didn't allow that.

**Use a dedicated MySQL account for the site**, not `root`. It needs no schema rights:

```sql
CREATE USER 'fenspace_app'@'localhost' IDENTIFIED BY '<a long random password>';
GRANT SELECT, INSERT, UPDATE, DELETE ON web.* TO 'fenspace_app'@'localhost';
```

Migrations are then run with an administrator account.

## 5. Course overview format

`course_overviews.sections` is a JSON array. Each section says where its information comes from
(`"official"`, such as the syllabus, or `"student"`):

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

Rows that don't match this format are ignored (and logged), so one bad row can't break a page.

## 6. Still development-only

- **Sign-in links and sessions** are kept in server memory: everyone is signed out when the
  server restarts. Emails go to the dev mailbox. A real identity provider and mail service come
  with the hardening milestone; until then the site refuses to start with `FENSPACE_ENV=production`.
- **Uploaded PDFs** are stored in `FENSPACE_FILE_STORAGE_DIR` on the server's disk. Keep that
  folder out of `/public` and include it in backups together with the database.

## 7. Tests

`npm run test:db` builds a throwaway database (`FENSPACE_TEST_DATABASE_URL`, name must end in
`_test`) from `db/base-schema.sql`, fictional rows and the migrations, then checks:

- the migrations apply, roll back to exactly the original schema, and apply again;
- every repository against the real tables (IDs, search, semesters, weeks, uniqueness of likes,
  accounts and ratings under concurrent requests, Q&A visibility rules, 0003's backfills,
  follows, activity, one open report per student, the audit log, search, catalog writes and
  `admin:grant`);
- registration, upload/download/vote/remove of a note with its file, ratings and Q&A through
  the real services.

## 8. Observations about the data

- Some courses appear more than once with different code suffixes, e.g. _Materials Science_ as
  `ENS205`, `ENS205-3` and `ENS205-6`. They are separate courses for the site; merge them in the
  table if they are the same course.
- `courses` has no description and `professors` no title, so neither is shown.
- All 8 majors belong to FENS. Students of other faculties can't pick their program until their
  majors are added.
