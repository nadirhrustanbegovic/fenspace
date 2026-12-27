# Existing database: discovery checklist

**For:** the owners and administrators of the existing database, and the FENSpace developers.
**Goal:** understand the existing system well enough to propose a safe integration. Nothing in
this checklist asks for, or allows, any change to the database.

Please answer what you can. "Unknown" is a valid answer. **Never paste passwords, connection
strings or keys into this document or into chat.** Share credentials only through an agreed
secure channel, and only once read-only access has been approved.

## 1. Ownership and approval

- [ ] Who owns the database, and who can approve read access, schema changes and writes?
- [ ] Is FENSpace allowed to read from it? To write to it? Under which conditions?
- [ ] Is there a change process (tickets, review, maintenance windows)?
- [ ] Are there institutional policies on student data (GDPR / local data protection law,
      retention, purpose limitation) that apply?

## 2. Technology and environments

- [ ] Database engine and version (e.g. PostgreSQL 16, MySQL 8, SQL Server 2022, Oracle, other).
- [ ] Where it runs (university server, cloud, managed service) and how it is reached (network,
      VPN, firewall rules).
- [ ] Is there a non-production copy (staging or test) we can use? Can it be refreshed?
- [ ] Backup schedule and restore procedure.
- [ ] Is there an existing API in front of the database that we should use instead of a direct
      connection?

## 3. Schema

- [ ] A schema export (tables, views, columns, types, primary and foreign keys, constraints,
      indexes). No data is needed for this step.
- [ ] Naming conventions and ID formats (integer, UUID, course codes).
- [ ] Are there separate schemas or databases per system? Could FENSpace get an isolated schema?
- [ ] Known data quality issues (duplicates, inconsistent codes, missing values).

## 4. Entities FENSpace needs

For each item: does it exist? Where (table, view or API)? Who keeps it up to date? How often?

- [ ] Students and identity: accounts, email addresses, faculty, program, year, enrollment status.
- [ ] Faculties and study programs.
- [ ] Courses: stable course identity (code, title, description), separate from a semester.
- [ ] Academic periods: academic years and semesters, with dates.
- [ ] Course offerings: course + semester (+ section), and which instructors teach them. How are
      multiple instructors represented?
- [ ] Teaching weeks or schedule: number of weeks per semester; topics if any.
- [ ] Instructors: identity or reference, and what may be shown publicly (display name only?).
- [ ] Existing files or document storage, if any.
- [ ] Anything resembling notes, forums, ratings or moderation that already exists.

## 5. Identity and sign-in

- [ ] Does IUS offer single sign-on for applications (Microsoft 365 / Entra ID, Google
      Workspace, CAS, other)? Could FENSpace be registered as an app?
- [ ] Are student mailboxes on `student.ius.edu.ba` hosted by Microsoft 365? (This affects link
      scanning and email delivery.)
- [ ] Does any existing system already hold login accounts for students that FENSpace should
      reuse instead of creating its own?
- [ ] How can we tell whether a student is currently enrolled (if that matters for eligibility)?

## 6. Privacy and access

- [ ] Which personal fields may FENSpace read? The intended minimum is display name, program,
      optional year, email (private) and role.
- [ ] May FENSpace store student-generated content (notes, questions, ratings) in the existing
      database, or must it use its own datastore?
- [ ] Requirements for audit logging, retention and deletion of student data.

## 7. Next steps after this checklist

> **Done for the team database (2026-12-14, D-27 to D-35).** Since D-43 the app keeps its own
> SQLite file and only copies the catalog from a local MySQL copy ([mysql.md](mysql.md)). The steps
> below still apply to any other existing database.

1. FENSpace developers fill in [entity-mapping.md](entity-mapping.md) from your answers, with no
   guessed mappings.
2. They propose an integration approach (read-only access to the existing data plus an isolated,
   app-owned area for student content), including privacy and deployment implications.
3. You review and approve it, or ask for changes.
4. Only then: read-only access to a non-production copy, an adapter implementation and the
   integration test suite. Any write or migration is planned with a backup and a rollback plan
   and tested outside production first.
