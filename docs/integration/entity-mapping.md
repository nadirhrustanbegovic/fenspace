# Entity mapping: FENSpace contracts → existing database

Fill this in from verified discovery answers ([discovery-checklist.md](discovery-checklist.md)).
**Do not guess:** similarly named tables are not assumed to be the same thing. Every row starts as
"Unknown" and changes only when confirmed by the database owners.

**Ownership** means the system that is the source of truth. **Decision** is one of: _read existing_,
_extend existing_ (needs approval), _app-owned_ (isolated schema or companion store), or _not needed_.

| FENSpace contract (code)                                   | Brief entity                   | Existing source (table / view / API)               | Identifier | Owner   | Missing fields / gaps                       | Decision                     | Status  |
| ---------------------------------------------------------- | ------------------------------ | -------------------------------------------------- | ---------- | ------- | ------------------------------------------- | ---------------------------- | ------- |
| `Account`, `Viewer` (`src/domain/identity.ts`)             | Identity / student profile     | Unknown                                            | Unknown    | Unknown | Display name, role, status may be app-owned | –                            | Unknown |
| `Faculty`, `Program` (`src/domain/catalog.ts`)             | Program / faculty              | Unknown                                            | Unknown    | Unknown | –                                           | –                            | Unknown |
| `Course`                                                   | Course                         | Unknown                                            | Unknown    | Unknown | –                                           | –                            | Unknown |
| `Instructor`                                               | Instructor                     | Unknown                                            | Unknown    | Unknown | Public display name policy                  | –                            | Unknown |
| `AcademicPeriod`                                           | Academic period                | Unknown                                            | Unknown    | Unknown | –                                           | –                            | Unknown |
| `CourseOffering`                                           | Course offering                | Unknown                                            | Unknown    | Unknown | Multiple instructors? Sections?             | –                            | Unknown |
| `CourseWeek`                                               | Course week                    | Unknown                                            | Unknown    | Unknown | Week count and topics may not exist         | –                            | Unknown |
| Followed course (milestone 4)                              | Followed course                | Unknown                                            | –          | –       | –                                           | Likely app-owned             | Unknown |
| Note, file asset (milestone 2)                             | Note / file asset              | Unknown                                            | –          | –       | File storage location                       | Likely app-owned             | Unknown |
| Note vote (milestone 2)                                    | Note vote                      | Unknown                                            | –          | –       | Unique (student, note)                      | Likely app-owned             | Unknown |
| Question, answer, reply (milestone 3)                      | Question / answer / reply      | Unknown                                            | –          | –       | –                                           | Likely app-owned             | Unknown |
| Content votes (milestone 3)                                | Question / answer / reply vote | Unknown                                            | –          | –       | Unique (student, target)                    | Likely app-owned             | Unknown |
| Difficulty rating (milestone 3)                            | Difficulty rating              | Unknown                                            | –          | –       | Unique (student, offering, instructor), 1–5 | Likely app-owned             | Unknown |
| Activity (milestone 4)                                     | Activity / notification        | Unknown                                            | –          | –       | –                                           | Likely app-owned             | Unknown |
| Report, moderation action (milestone 4)                    | Report / moderation action     | Unknown                                            | –          | –       | Audit timestamps                            | Likely app-owned             | Unknown |
| Magic links, sessions (`src/server/ports/auth-gateway.ts`) | (auth infrastructure)          | Unknown: may be handled by SSO or the auth library | –          | –       | –                                           | Depends on identity decision | Unknown |

## Notes and open questions

- Record here any duplicate records, inconsistent codes or ownership conflicts found during
  discovery, and how each was resolved.
