# Rebuild record: from Next.js to the course technologies

**Status:** Complete (phases 0 to 7) · **Branch:** `overhaul` · **Last updated:** 2026-12-27
**Decisions:** D-42 to D-52 in [decisions.md](decisions.md) · **Allowed technologies:**
[course-technologies.md](course-technologies.md)

FENSpace was first built with Next.js, Tailwind, shadcn/ui and MySQL (milestones 1 to 4, commit
`b4ad760` on branch `milestone-4`). The team then required that it use only what the web
development course teaches (D-42). It was rebuilt in phases as `frontend/` (Vite, React, React
Router, plain CSS) and `backend/` (Express, SQLite). How the result works is described in
[architecture.md](architecture.md).

## Phases

Each phase stopped for the team's approval before the next one started.

| Phase | Scope                                                                                 | Decisions | Status |
| ----- | ------------------------------------------------------------------------------------- | --------- | ------ |
| 0     | Decisions, project rules, `overhaul` branch                                           | D-42–D-46 | Done   |
| 1     | Skeleton: both folders, API proxy, middleware, SQLite schema and data copy, theme,    | D-43,     | Done   |
|       | page shell, landing page, guidelines, not-found page                                  | D-46      |        |
| 2     | Accounts: register, sign in, sign out, sessions, protected pages, roles               | D-47      | Done   |
| 3     | Courses and Study Notes: directory, search, weekly notes, PDF uploads, votes          | D-48      | Done   |
| 4     | Course overview and Q&A: syllabus data, questions, answers, accepting, locking, votes | D-49      | Done   |
| 5     | Community: Home with followed courses, activity, Top Contributors, profiles, search   | D-50      | Done   |
| 6     | Moderation and admin: reports, hiding, users and roles, audit log, catalog edits      | D-51      | Done   |
| 7     | Finish: rewrite the docs, remove the Next.js app, final checks                        | D-52      | Done   |

## What changed for users

Every feature of milestones 1 to 4 was kept. These details changed, mostly because the course
doesn't cover what they needed:

- **Theme:** Light and Dark only. The "System" option needed `matchMedia` or media queries
  (D-46).
- **Font:** Inter now loads from Google Fonts instead of being self-hosted (D-46).
- **Uploads:** no progress bar. The file uploads as soon as it is chosen (D-48).
- **Forms open in place** instead of in dialogs: editing, reporting, every moderator action
  (D-48, D-51).
- **Addresses** use path parameters only, e.g. `/search/:query` instead of `?q=` (D-48, D-50).
- **Search** opens from a search icon in the header instead of a search box, which only fit on
  wide screens (D-50).
- **Top Contributors:** the podium stays in rank order 1, 2, 3 (D-50).
- **Moderators** see the open-report count on `/admin` instead of in the account menu, which
  now links there (D-51).
- **A course without a semester** shows an empty state instead of Q&A. None of the catalog
  courses lacks one (D-49).
- **Locking a discussion** now needs a reason, like every other moderator action (D-51).
- **Sign-in links and sessions** are stored in SQLite, so they survive a restart (D-47).

## What changed for developers

- **Data:** SQLite replaced MySQL as the app's database (D-43). MySQL remains only as the source
  of the catalog, through development tools now in `backend/` (D-52).
- **Validation:** hand-written checks replaced Zod. **Components:** plain React and CSS Modules
  replaced shadcn/ui, Radix and Tailwind. **Icons:** SVG files replaced the lucide-react package.
- **Tests:** Vitest in `backend/` and Playwright in `frontend/` replaced the root suites (D-45).
  The MySQL test suite (`npm run test:db`) was removed with the Next.js app, because it tested
  the Next.js MySQL adapter.
- **Removed (D-52):** `src/`, `tests/`, the Next.js, ESLint, Tailwind, shadcn and root Vitest and
  Playwright configs, `.env.development`, and the MySQL `admin:grant` script. The root package now
  holds only Prettier.
- **Syllabus import (D-53):** the one-off script used for D-51 is now `npm run syllabi:fetch` and
  `npm run syllabi:import` in `backend/`, so it can be repeated for the next semester.
