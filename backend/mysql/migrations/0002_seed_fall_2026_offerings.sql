-- FENSpace integration, step 2: course offerings for the current semester.
--
-- course_offerings was empty, so no course had a semester and nothing could be posted.
-- Approved by the team on 2026-12-14: add one offering per course for Fall 2026/2027,
-- without a professor. Assign professors (needed for difficulty ratings) or delete courses
-- that aren't taught this semester directly in the table. Courses that already have a
-- Fall 2026/2027 offering are skipped. Undo: 0002_seed_fall_2026_offerings.down.sql.

INSERT INTO `course_offerings` (`course_id`, `professor_id`, `semester_id`)
SELECT c.`course_id`, NULL, s.`semester_id`
FROM `courses` AS c
JOIN `semesters` AS s ON s.`semester_name` = 'Fall' AND s.`academic_year` = '2026/2027'
WHERE NOT EXISTS (
  SELECT 1 FROM `course_offerings` AS o
  WHERE o.`course_id` = c.`course_id` AND o.`semester_id` = s.`semester_id`
)
ORDER BY c.`course_id`;
