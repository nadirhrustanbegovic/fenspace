-- Undo 0002_seed_fall_2026_offerings: removes Fall 2026/2027 offerings that still have no
-- professor and that nothing refers to yet (no notes, questions, answers or overview).
-- Offerings in use are kept.

DELETE o FROM `course_offerings` AS o
JOIN `semesters` AS s ON s.`semester_id` = o.`semester_id`
WHERE s.`semester_name` = 'Fall'
  AND s.`academic_year` = '2026/2027'
  AND o.`professor_id` IS NULL
  AND NOT EXISTS (SELECT 1 FROM `notes` AS n WHERE n.`offering_id` = o.`offering_id`)
  AND NOT EXISTS (SELECT 1 FROM `questions` AS q WHERE q.`offering_id` = o.`offering_id`)
  AND NOT EXISTS (SELECT 1 FROM `answers` AS a WHERE a.`offering_id` = o.`offering_id`)
  AND NOT EXISTS (SELECT 1 FROM `difficulty_ratings` AS r WHERE r.`offering_id` = o.`offering_id`)
  AND NOT EXISTS (SELECT 1 FROM `course_overviews` AS v WHERE v.`offering_id` = o.`offering_id`);
