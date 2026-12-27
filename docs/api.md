# FENSpace API

**For:** developers working on `frontend/` or `backend/` · **Last updated:** 2026-12-24
**See also:** [architecture.md](architecture.md) (how the API is built)

The backend is a JSON REST API under `/api`. The frontend calls it with `fetch()` through
`frontend/src/api.ts`. In development, Vite forwards `/api` to the backend on port 3001, so the
browser talks to a single origin.

- **Bodies** are JSON (at most 100 KB). The one exception is `POST /api/uploads`, which takes
  the raw PDF.
- **Errors** are JSON: `{ "error": "…" }`. Form errors add the field messages:
  `{ "error": "…", "fields": { "title": "…" } }`. Typical codes: 400 for input checks, 401 when
  signed out, 403 without permission or from another site, 404 for anything missing or hidden,
  409 for a wrong state (hiding a hidden post), 413 for a body that's too large, and 429 for rate
  limits.
- **Sign-in** is a session cookie (`fenspace_session`, HttpOnly, `Path=/api`). Requests that
  change data and come from another `Origin` are refused.

## Routes

"Signed in" means any active account. The permissions belong to roles: students have
`content:create`, `content:vote`, `content:report` and `rating:submit`. Moderators also have
`moderation:review`, `moderation:act` and `faq:manage`. Admins also have `catalog:manage`,
`roles:manage` and `audit:read`. Both checks run in middleware on the server
(`requireViewer`, `requirePermission`).

| Route                                                         | Who                 | What it does                                               |
| ------------------------------------------------------------- | ------------------- | ---------------------------------------------------------- |
| `GET /health`, `GET /public-config`, `GET /programs`          | Anyone              | Health check, email domains and dev tools on/off, programs |
| `POST /auth/register`, `POST /auth/login`                     | Anyone              | Email a sign-in link (5 per address per 15 min)            |
| `POST /auth/check-link`, `POST /auth/verify`                  | Anyone              | Check a link; redeem it and start a session                |
| `POST /auth/logout`, `GET /auth/me`                           | Anyone              | End the session; the signed-in account or null             |
| `GET /courses`, `GET /courses/:courseId`                      | Signed in           | Course directory; one course and its semesters             |
| `GET /courses/:courseId/notes`, `…/notes/weeks/:week`         | Signed in           | Week cards; all notes of one week                          |
| `PUT /courses/:courseId/follow`                               | Signed in           | Follow or unfollow (`{"following":true}`)                  |
| `POST /uploads`, `POST /notes`                                | `content:create`    | Upload a PDF; create the note from it                      |
| `PATCH /notes/:noteId`, `DELETE /notes/:noteId`               | Signed in (author)  | Edit or remove an own note                                 |
| `PUT /notes/:noteId/vote`                                     | `content:vote`      | Set or clear a vote (`{"voted":true}`)                     |
| `GET /notes/:noteId/file`                                     | Signed in           | The PDF (`?download=1` to save it)                         |
| `GET /courses/:courseId/overview`                             | Signed in           | Course overview and difficulty ratings                     |
| `PUT /offerings/:offeringId/rating`                           | `rating:submit`     | Rate the difficulty (`{"score":1…5}`)                      |
| `GET /courses/:courseId/faq`, `…/discussion`                  | Signed in           | FAQ entries; discussion (`?sort=`, `?page=`)               |
| `POST /courses/:courseId/faq`                                 | `faq:manage`        | Add an FAQ entry                                           |
| `POST /courses/:courseId/questions`                           | `content:create`    | Ask a discussion question                                  |
| `GET`, `PATCH`, `DELETE /questions/:questionId`               | Signed in (author)  | Read a question; edit or remove an own one                 |
| `POST /questions/:questionId/promote`                         | `faq:manage`        | Move a discussion question into the FAQ                    |
| `PUT /questions/:questionId/lock`                             | `moderation:act`    | Lock or unlock, with a reason                              |
| `PUT /questions/:questionId/accepted`                         | Signed in (asker)   | Accept an answer, or clear it                              |
| `POST /questions/:questionId/answers`                         | `content:create`    | Answer                                                     |
| `POST /answers/:answerId/replies`                             | `content:create`    | Reply to an answer                                         |
| `PATCH`, `DELETE /answers/:answerId`, `/replies/:replyId`     | Signed in (author)  | Edit or remove an own answer or reply                      |
| `PUT /questions/…/vote`, `/answers/…/vote`, `/replies/…/vote` | `content:vote`      | Set or clear a vote                                        |
| `GET /home`, `PUT /home/seen`                                 | Signed in           | Home (followed courses, activity); mark as seen            |
| `GET /contributors`                                           | Signed in           | Top Contributors (this semester; `?period=all`)            |
| `GET /profile`, `PATCH /profile`                              | Signed in           | Own profile; change program and year                       |
| `GET /people/:profileId`                                      | Signed in           | A public profile                                           |
| `GET /search`                                                 | Signed in           | Search courses, notes and Q&A (`?q=`)                      |
| `POST /reports`                                               | `content:report`    | Report a post (10 per hour)                                |
| `GET /moderation`                                             | `moderation:review` | The moderation queue                                       |
| `POST /moderation/:targetType/:targetId/hide`                 | `moderation:act`    | Hide a post (also `/restore`, `/dismiss`)                  |
| `GET /admin/summary`                                          | `moderation:review` | Open report count and the areas this role sees             |
| `GET /admin/accounts`                                         | `roles:manage`      | Search accounts (`?q=`)                                    |
| `PUT /admin/accounts/:profileId/role`, `/status`, `/name`     | `roles:manage`      | Role, suspension, display name                             |
| `GET /admin/audit`                                            | `audit:read`        | Audit log, 25 per page (`?page=`)                          |
| `GET /admin/catalog/semesters`, `PUT …/semesters/:id`         | `catalog:manage`    | Semester dates and teaching weeks                          |
| `GET /admin/catalog/courses/:courseId`, `POST …/offerings`    | `catalog:manage`    | A course's semesters; add a semester                       |
| `PUT /admin/catalog/offerings/:offeringId`                    | `catalog:manage`    | Set the professor                                          |
| `GET`, `PUT /admin/catalog/offerings/:offeringId/overview`    | `catalog:manage`    | Edit the course overview                                   |
| `GET /dev/mailbox`                                            | Anyone              | Development only: the emails "sent" so far                 |

The routes are in `backend/src/routes/`, one file per area. `/dev/mailbox` doesn't exist when
`FENSPACE_ENV=production`.

## Trying it with cURL

Start the backend (`npm run dev` in `backend/`), then:

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/programs
curl -X POST http://localhost:3001/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"name.surname@student.ius.edu.ba"}'
curl http://localhost:3001/api/dev/mailbox
```

Most routes need a session. Redeem the token from the mailbox link with cURL's cookie jar
(`-c jar.txt` on `POST /api/auth/verify` with `{"token":"…"}`), then send the jar with
`-b jar.txt`. A note is shared in two steps: upload the PDF, then create the note with the
`upload.id` that the first request returned.

```bash
curl -b jar.txt http://localhost:3001/api/courses
curl -b jar.txt "http://localhost:3001/api/courses/12/notes?offering=340"
curl -b jar.txt -H "Content-Type: application/pdf" --data-binary @lecture.pdf \
  "http://localhost:3001/api/uploads?name=lecture.pdf"
curl -b jar.txt -H "Content-Type: application/json" http://localhost:3001/api/notes -d \
  '{"offeringId":340,"weekNumber":3,"title":"Week 3 summary","uploadId":1,"confirmRights":true}'
curl -b jar.txt -X PUT -H "Content-Type: application/json" -d '{"voted":true}' \
  http://localhost:3001/api/notes/7/vote
curl -b jar.txt -o notes.pdf "http://localhost:3001/api/notes/7/file?download=1"
```

Course Q&A works the same way. Ask a question, answer it, then (as the asker) accept the answer
with the `answerId` that the answer request returned:

```bash
curl -b jar.txt "http://localhost:3001/api/courses/12/overview?offering=340"
curl -b jar.txt -X PUT -H "Content-Type: application/json" -d '{"score":3}' \
  http://localhost:3001/api/offerings/340/rating
curl -b jar.txt "http://localhost:3001/api/courses/12/faq?offering=340"
curl -b jar.txt "http://localhost:3001/api/courses/12/discussion?offering=340&sort=popular&page=1"
curl -b jar.txt -H "Content-Type: application/json" http://localhost:3001/api/courses/12/questions \
  -d '{"title":"Are the lab reports graded weekly?","details":"","offeringId":340}'
curl -b jar.txt -H "Content-Type: application/json" http://localhost:3001/api/questions/5/answers \
  -d '{"body":"Yes, every Friday in my semester.","offeringId":null}'
curl -b jar.txt -X PUT -H "Content-Type: application/json" -d '{"answerId":9}' \
  http://localhost:3001/api/questions/5/accepted
```

Home, following, Top Contributors, profiles and search. `upTo` is the `computedAt` time that
`GET /api/home` returned. A profile ID is the 16-character `profileId` from any author,
leaderboard or profile response:

```bash
curl -b jar.txt -X PUT -H "Content-Type: application/json" -d '{"following":true}' \
  http://localhost:3001/api/courses/12/follow
curl -b jar.txt http://localhost:3001/api/home
curl -b jar.txt -X PUT -H "Content-Type: application/json" \
  -d '{"upTo":"2026-12-23T10:00:00.000Z"}' http://localhost:3001/api/home/seen
curl -b jar.txt "http://localhost:3001/api/contributors?period=all"
curl -b jar.txt http://localhost:3001/api/profile
curl -b jar.txt -X PATCH -H "Content-Type: application/json" \
  -d '{"programId":7,"yearOfStudy":3}' http://localhost:3001/api/profile
curl -b jar.txt http://localhost:3001/api/people/3f9c2a71b04d8e65
curl -b jar.txt "http://localhost:3001/api/search?q=linked%20list"
```

Reports, moderation and admin. Moderator and admin routes need a jar from a moderator or admin
account. Every action except the catalog edits needs a `reason`:

```bash
curl -b jar.txt -H "Content-Type: application/json" http://localhost:3001/api/reports \
  -d '{"targetType":"answer","targetId":9,"reason":"inaccurate","details":"Wrong exam date"}'
curl -b jar.txt http://localhost:3001/api/moderation
curl -b jar.txt -H "Content-Type: application/json" -d '{"reason":"Shares a phone number"}' \
  http://localhost:3001/api/moderation/answer/9/hide
curl -b jar.txt -X PUT -H "Content-Type: application/json" \
  -d '{"locked":true,"reason":"Heated thread"}' http://localhost:3001/api/questions/5/lock
curl -b jar.txt "http://localhost:3001/api/admin/accounts?q=lena"
curl -b jar.txt -X PUT -H "Content-Type: application/json" \
  -d '{"role":"moderator","reason":"Helps in CSX101"}' \
  http://localhost:3001/api/admin/accounts/3f9c2a71b04d8e65/role
curl -b jar.txt "http://localhost:3001/api/admin/audit?page=2"
curl -b jar.txt -X PUT -H "Content-Type: application/json" \
  -d '{"startsOn":"2027-02-15","endsOn":"2027-06-11","weekCount":15}' \
  http://localhost:3001/api/admin/catalog/semesters/2
curl -b jar.txt -X PUT -H "Content-Type: application/json" -d '{"professorId":4}' \
  http://localhost:3001/api/admin/catalog/offerings/340
```
