> **Note (2026-11-29):** The final product name is **FENSpace**; the brief below still uses its
> original working name "FENS Hub". Decisions made since the brief was written are recorded in
> [decisions.md](decisions.md). This file is kept verbatim as the primary product reference.

# FENS Hub — Project context and product specification

**Status:** Initial MVP brief | **Audience:** AI coding agents and project developers | **Working name:** FENS Hub (not final)

## 1. Product vision and scope

Build a student-driven academic companion for the Faculty of Engineering and Natural Sciences (FENS) at the International University of Sarajevo (IUS). The platform should reduce the friction of finding notes, understanding courses, preparing for assessments and asking classmates for help. It should preserve useful student knowledge across academic years and make it discoverable through community voting.

This is a student community platform, not an official university learning management system. Do not imply university endorsement or present student contributions as official information unless their source is verified.

### MVP priorities

- **Required:** Public landing page; registration and login with verified IUS email; protected dashboard; persistent navigation and logout; course directory; weekly study notes with upload, preview and voting; course overview, instructor-specific difficulty ratings, community FAQs and open Q&A discussions.
- **Supporting MVP capabilities:** Basic student profiles, course following, recent activity, search, content reporting, moderation and administrative course management. Keep these lightweight and implement them in stages.
- **Deferred:** AI tutoring, GPA and grade calculators, flashcards, quizzes, study groups, planner, exam countdown, assignment tracker, timetable, elective guide, bookmarks, authorized past-exam library, marketplace, contributor badges and expansion to other faculties. Do not build these until the core experience is working.

### Product principles

- Built by students, for students: contributions and voting drive useful content to the top.
- Course-centric: organize knowledge around a course, its teaching period and week rather than a generic social feed.
- Easy to use on desktop and mobile; minimal steps to find a note or ask a question.
- Modular, maintainable and compatible with the existing database; avoid premature technology commitments.

## 2. Technical direction and existing database

### Technology decisions are open

Build a web application using HTML, CSS and JavaScript or a suitable framework/library. Vanilla JavaScript and CSS are not requirements. React, Vue, Svelte, TypeScript, Tailwind or other appropriate tools may be used if justified by the project, existing repository and team skill set. Do not introduce unnecessary complexity. The backend, authentication provider, file storage, hosting and database access strategy are not yet chosen. Supabase is an option only if compatible with the existing infrastructure; it is not a requirement.

### Existing database is a primary constraint

The team already has a database, but its engine, schema, data, access method, ownership and operational constraints are not yet understood. Treat it as an existing system to investigate and integrate with, not something to replace. Do not assume it is PostgreSQL, Supabase, or a clean database.

Before connecting to or changing it:

1. Inspect the existing repository, documentation and configuration; ask for authorized connection details and a schema export or read-only access. Never request secrets in source code or commit them to version control.
2. Identify database engine/version, tables, views, primary and foreign keys, constraints, existing users, courses, instructors, academic periods, authentication arrangements and access controls. Establish which system owns each entity and whether file storage or APIs already exist.
3. Document a mapping of required application entities to existing entities, including identifiers, missing fields, data ownership, duplicates and integration gaps. Do not invent mappings or infer that two similarly named entities are identical.
4. Propose an integration approach: reuse existing tables/APIs where appropriate; add isolated app-owned tables or a separate companion datastore linked by stable IDs if necessary. Prefer non-destructive, backward-compatible changes. Review privacy, authorization and deployment implications.
5. Obtain approval before production writes, migrations, schema changes, imports or destructive operations. Test approved migrations in a non-production environment with a backup and rollback plan. Do not duplicate existing accounts or courses without a reason.

### Architecture while database details are unknown

Use a clearly defined data-access layer (repositories/services or equivalent) for authentication, course catalog, notes, votes, questions, ratings and activity. Keep UI components independent of database-specific calls. Define application-level contracts and stable IDs, then implement a mock adapter with fictional seed data for local development. Replace the adapter with the real integration after discovery; label mock mode and never silently fall back to fictional data in production.

A reasonable logical flow is: browser UI → application/service or authorized API → data-access adapter → existing database and approved storage. The exact architecture must follow the discovered infrastructure. Privileged operations and credentials belong on a trusted server or equivalent secure managed backend, never in browser code.

## 3. Information architecture and shared interface

### Main routes (illustrative, not mandatory)

| Page | Purpose |
| --- | --- |
| `/` | Public landing page with product introduction and registration/login actions |
| `/login`, `/register` | Authentication and email verification flow |
| `/dashboard` | Protected student homepage, recent activity and followed courses |
| `/courses` | Searchable course directory, shared by notes and Q&A |
| `/courses/:id/notes` | Weekly notes for a chosen course/offering |
| `/courses/:id/notes/:week` | All submissions for the selected week |
| `/courses/:id/qa` | Course overview, FAQ and discussion tabs or sections |
| `/questions/:id` | Individual question and replies |
| `/profile` | Student profile, contributions and preferences |
| `/admin` | Restricted administration and moderation |

Use equivalent routes if required by the chosen framework. Preserve course selection when switching between Study Notes and Course Q&A.

### Shared authenticated header

Place the app icon/logo at the top left; clicking it returns to the dashboard. Include Home, Study Notes, Course Q&A, and optionally My Courses, plus profile access and a clearly accessible logout option. Show the current section. On mobile, collapse navigation without hiding access to the core features. Reuse the same header and layout across protected pages.

## 4. Public pages, authentication and dashboard

### Public landing page

Provide a simple introduction explaining the two initial features, community benefits, and IUS student eligibility. Prominent actions: Register/Get started and Log in. Use a clean design; do not display private student content publicly.

### Registration and login

- Registration: name/display name, IUS email, password if applicable, study program and optional year of study. Allow course selection during onboarding or later.
- Confirm the actual approved IUS student email domain(s) and identity policy with the team. Validate eligibility on the trusted backend, require email verification before protected access, and reuse the existing identity system if available and appropriate. Do not assume an email suffix alone proves current FENS enrollment.
- Login: verified IUS identity; clear error and verification states, password recovery where supported, session persistence and logout. Protect routes and API/data access independently of UI visibility.
- Do not expose private email addresses to other students. If the existing database contains student records, obtain authorization and minimize access; do not import unnecessary personal information.

### Authenticated dashboard

Welcome the student, show entry points to Study Notes and Course Q&A, a searchable course directory, followed courses and recent activity. Activity should prioritize the student's followed courses: newly uploaded notes, new questions or answers, and optionally upvotes received. Link each activity to its destination. Provide a helpful empty state for new users and the ability to discover/follow courses. Do not require following a course to browse it.

### Course directory

List course code, title and available academic offerings; allow search by title/code and optional filtering by program, semester and academic year. Use real course data when authorized and available; examples in development must be clearly fictional. Show useful counts where available, such as notes or questions.

## 5. Core feature A — weekly study notes

### Student workflow

1. Choose Study Notes in the header, then select a course and, where relevant, its academic offering.
2. See a visual weekly overview with one card per teaching week. Display week number, topic if known, featured notes, author display name, upload date, file type, vote count and a direct preview/open action.
3. By default, feature the highest-upvoted eligible notes for each week. Show a link such as “View all submissions” with the count; the week detail lists every available submission, ordered by votes by default, with an optional newest-first view.
4. Open a note in the browser when supported (prefer PDF preview) and allow download. For unsupported formats, offer a safe download instead. Show an empty state with an upload action when no notes exist.
5. Upload notes by selecting the course/offering, academic period and week; supply a title, optional description and document. Preselect context if uploading from a week. Show progress, validation, success and errors; the new note becomes visible after required checks.

### Note rules and edge cases

- Prefer PDFs for MVP. Images, DOCX and PPTX may be enabled after secure file handling is confirmed. Decide size/type limits based on approved storage; verify file content/type server-side, use safe filenames, and scan uploads where possible.
- A verified student can upvote a note once and toggle the vote off. Enforce uniqueness in persistent storage; never trust a client-supplied total. Ranking is derived from eligible votes. Suggested tie-breaker: newest submission, then stable ID for deterministic ordering.
- Recalculate or refresh ranking after a successful vote so the top note can change. Handle concurrent votes, retries and failed requests without duplicate votes or false counts.
- Keep past academic periods accessible and clearly labeled; do not silently mix old notes with current content. Weeks are configurable rather than assuming a fixed number.
- Authors may edit metadata or remove their own submissions, subject to moderation policy. Moderators can hide unsuitable content. Removing or hiding a note must exclude it from ranking and prevent unauthorized file access.
- Only permit sharing materials the uploader is authorized to distribute. Provide reporting for inaccurate, inappropriate, copyrighted or sensitive content. Avoid sharing active assessment answers or unauthorized exams.

## 6. Core feature B — course Q&A and knowledge base

Every course has a Q&A area containing three distinct sections. Keep switching between them easy, with the current course and academic context visible.

### A. General course overview and difficulty

Display course code/name, description, applicable instructors, assessment structure, attendance expectations, recommended resources and study advice when available. Identify the source and academic period of information. Clearly distinguish verified official information from student-reported experience, and encourage checking the current syllabus for authoritative assessment details.

Allow students to submit a difficulty rating on a 1–5 scale (1 = very easy, 5 = very difficult). Associate ratings with a course, instructor and academic offering/period, not the instructor as a person. Display average and number of ratings for each instructor/course combination; optionally show a course-level aggregate with context. Allow one rating per student per relevant offering, editable rather than duplicated. Display only aggregates publicly, never individual rating identities. Suggested privacy default: suppress results with fewer than five ratings, pending team approval. If no eligible data exists, show “Not enough ratings yet.”

### B. Frequently asked questions (FAQ)

Maintain a curated set of recurring questions per course, initially created by an admin/moderator. Example questions: How should I prepare for the midterm? Is the final cumulative? What resources are useful? How is the course assessed? Is attendance required?

Students can submit multiple alternative answers to a FAQ, read all existing answers and upvote useful answers once each (toggleable). Show the most-upvoted eligible answer by default; expand to see alternatives and offer an “Add answer” action. Use the same deterministic ranking and server-side voting guarantees as notes. Show author display name and date/academic period so older advice is identifiable. When no answer exists, invite the first answer. Moderators can promote useful discussion questions into the FAQ without losing attribution or unnecessarily duplicating content.

### C. Open discussion / student Q&A

Provide a course-specific comment/forum space where students can post any relevant question or discussion, write answers, reply to answers and upvote useful contributions. Include title, body, author display name, posting time, vote count, reply count and optional resolved status. Offer filters for latest, popular and unanswered questions, with pagination when needed. Individual question pages display the discussion thread and reply composer. Use limited-depth replies for a readable mobile experience.

Question authors can mark an answer as accepted/resolved and revise their own content; accepted answers and most-upvoted answers are distinct concepts. Moderators can hide or lock inappropriate discussions. Preserve attribution and handle deleted content without exposing private information. Keep the discussion area conversational rather than forcing every post into the FAQ.

## 7. Supporting capabilities and moderation

### Profiles and activity

Basic student profiles may show display name, study program, optional year, followed courses, uploaded notes, questions, answers and aggregate contributions/upvotes. Do not expose email addresses or private account details. Allow students to manage their own profile and course selections. A public reputation leaderboard is not required; badges and gamification are deferred.

### Roles and access

| Role | Intended permissions |
| --- | --- |
| Visitor | Public landing and authentication only |
| Verified student | Browse permitted courses, upload notes, vote, post and answer questions, rate difficulty, report content and edit own content |
| Moderator | Review reports, hide/restore content, manage curated FAQs and moderate discussions |
| Administrator | Manage roles, course catalog, instructors, periods, offerings and application configuration |

Roles must be enforced in trusted authorization checks, not just hidden buttons. Prevent self-promotion to moderator/admin and keep privileged actions auditable. Assign admin access through an approved process. Provide report reasons, a moderation queue and a simple resolution workflow. Publish community guidelines covering respectful conduct, academic integrity and authorized file sharing. Avoid unmoderated personal attacks or private information in course reviews.

## 8. Conceptual data model — not a physical schema

These are logical entities required by the app, not instructions to create tables. Map to the existing database first; actual naming, IDs, storage engine, schema and ownership depend on discovery.

| Entity | Purpose / important relationships |
| --- | --- |
| Identity / Student profile | Existing authenticated identity, display name, program, role/eligibility |
| Program / Faculty | Academic organization and course associations |
| Course | Stable catalog identity, code, title, description |
| Instructor | Approved instructor identity/reference |
| Academic period | Academic year, semester, relevant dates |
| Course offering | Course + period + section/instructor associations; support multiple instructors if needed |
| Course week | Offering + week number, optional topic; unique within offering |
| Followed course | Student + course or offering; unique follow relationship |
| Note / File asset | Offering/week, author, title, description, storage reference, timestamps, visibility |
| Note vote | Student + note; unique pair |
| Question | Course, optional offering, type (FAQ/discussion), author, title/body, state, timestamps |
| Answer | Question + author, body, timestamps, visibility, optional accepted state |
| Reply / Comment | Parent answer/question/reply, author, body, timestamps, visibility |
| Question / Answer / Reply vote | Student + target; unique per target and voter |
| Difficulty rating | Student + course/offering + instructor; score 1–5, unique permitted rating combination |
| Activity / Notification | Event type, recipient/audience, linked entity, timestamp, read state if applicable |
| Report / Moderation action | Reporter, target, reason, status, moderator, audit timestamps |

Maintain a stable Course identity separate from term-specific Course Offerings. Notes belong to an offering/week, while reusable FAQs may belong to the course with answers tagged by period. Ratings belong to a specific instructor/offering combination. Resolve how multiple instructors are represented during discovery. Preserve existing IDs where appropriate and avoid redundant student records.

The backend should enforce referential integrity, vote/rating uniqueness, valid rating range and consistent authorization. Index frequently queried course/week, visibility and ranking fields where supported. Use atomic writes or equivalent guarantees for votes. Store files in approved private storage with access-controlled URLs; keep metadata in the appropriate database. Do not assume the existing database stores binary files.

## 9. Design and quality requirements

### UI direction

Aim for a modern academic productivity app: clean, uncluttered pages, clear typography, card-based weekly notes, compact navigation and readable discussion threads. Suggested visual palette (not mandatory): navy #17365D, blue #3478D4, light background #F4F6FA, white cards and dark text #1E293B. Use a consistent icon set, accessible contrast, spacing, visible focus indicators, semantic controls and responsive layouts. Avoid heavy animation or complex dashboards. Do not use official university branding without permission.

### Security, privacy and reliability

- Enforce verified student eligibility, ownership and role permissions on every relevant backend operation. Use database policies such as row-level security where supported, or equivalent authorization. Never expose database credentials, service tokens or privileged keys to clients.
- Use established authentication; do not implement custom password storage. Validate inputs, escape/sanitize user-generated content, and mitigate injection, XSS, CSRF where relevant, spam and abuse. Rate-limit sensitive actions and uploads.
- Provide private file access, validated uploads, data minimization and appropriate retention/deletion procedures. Confirm applicable institutional policies and privacy obligations before launch.
- Provide loading, empty, validation, error and success states. Handle expired sessions, missing courses, deleted content, upload failures and concurrent votes gracefully. Use pagination for growing lists and accessible keyboard/mobile interactions.
- Separate development and production configuration, use environment variables and a safe example config, and keep test fixtures fictional. Include setup, test and deployment documentation. Do not claim an integration works without testing it.

## 10. Delivery plan and acceptance criteria

### Implementation sequence

1. **Discovery and planning:** Inspect project files; document known and unknown infrastructure; propose architecture, integration options, routes, entity contracts, risks and tests. Seek database-owner approval for changes.
2. **Foundation:** Establish project structure, shared layout, public pages, protected routes, mock data adapter and auth interface. Implement real authentication once the approved identity provider is known; mock authentication is development-only.
3. **Study Notes:** Build course directory, weekly cards, all-submissions view, file preview/upload interfaces and voting. Integrate with approved data/storage and test persistence and permissions.
4. **Course Q&A:** Add course overview, difficulty aggregation, curated FAQs, answer voting, discussion and replies. Validate academic-period scoping and moderation behavior.
5. **Supporting features:** Add profile, course following, recent activity, search and basic admin/moderation; complete accessibility, security and integration testing.
6. **Pilot:** Test with a small authorized student group, collect feedback, seed approved course information, fix issues and launch only after production readiness review.

### Minimum acceptance checks

- Public visitors cannot retrieve private notes, student content or protected routes. Verified eligible users can sign in, refresh a session and log out; unverified or ineligible users are blocked.
- Students can locate a course, switch between notes and Q&A, and return to the dashboard via the logo. Mobile layouts remain usable.
- Weekly overview features exactly the top eligible note (or an empty state). All submissions remain discoverable, and a permitted upload opens/downloads successfully.
- Votes persist, toggle correctly, cannot be duplicated by retries/concurrency, and update rankings; a user cannot edit another student's note or manipulate counts.
- FAQ top answer is ranked by votes; alternatives are accessible; students can ask, answer and reply in discussions. Accepted answers are distinguished from top-voted answers.
- Difficulty ratings remain scoped to the correct course/instructor/period, enforce valid unique scores, and do not reveal individual raters.
- Activity links, course filters and empty/error states work. Reports can be reviewed by authorized moderators; students cannot access admin operations.
- Existing database integration preserves existing records, uses approved access paths and passes integration tests; no unapproved migrations or destructive changes occur.

## 11. Open decisions and AI agent instructions

### Decisions to confirm with the team

- Existing database engine, schema, access method, owners, allowed operations and identity system; whether a companion datastore is acceptable.
- Approved IUS email domain(s), whether non-FENS IUS students may join, and how eligibility is verified.
- Actual course catalog, semester/week structure, instructor assignments, authority for official information and data synchronization.
- Frontend/backend stack, deployment environment, file storage, supported file types/limits and security policies.
- Final app name/branding, moderation responsibilities, rating privacy threshold and academic integrity guidelines.

### Instructions for the AI coding agent

Treat this brief as the product context, not permission to make unapproved infrastructure changes. First inspect the repository and identify existing conventions, then present an implementation plan, proposed stack with rationale, directory structure, routes, data contracts, integration discovery checklist and milestones. Clearly separate confirmed requirements, assumptions and questions. Do not force Supabase, vanilla CSS/JS or any other technology choice. Reuse existing infrastructure and components where sensible.

If real database access is unavailable, implement a clearly labeled local mock adapter and continue with UI and service contracts; do not pretend data is persisted to the existing database. Never hardcode real secrets or real student records. Keep changes modular and incremental, test each milestone, document decisions and integration steps, and prioritize the MVP. Before any destructive operation or production connection/write, obtain explicit approval. Do not implement deferred features unless asked.

The desired end state is a useful, secure, extensible student companion with the two core features working end-to-end against an approved data source, and a clean path to future additions.
