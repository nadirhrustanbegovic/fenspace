-- FENSpace integration, step 1: extend the team database so the website can use it.
--
-- Approved by the team on 2026-12-14 ("extend your tables"). What changes:
--   * New columns on students, semesters, notes, questions and answers.
--   * Made optional: students.password_hash (sign-in is passwordless, by emailed link) and
--     questions.note_id (questions now belong to a course; a note link stays possible).
--   * Fixed: answers.student_id pointed at questions.student_id; it now points at students.
--   * New unique key: one like per student and note.
--   * New tables: replies, question_likes, answer_likes, reply_likes, difficulty_ratings,
--     course_overviews.
-- Nothing is dropped and no existing row is deleted. MySQL can't roll back DDL, so take a
-- backup before applying this to a database that matters (see docs/integration/mysql.md).
-- Undo: 0001_fenspace_integration.down.sql.

-- Students: passwordless accounts, roles and suspension.
ALTER TABLE `students`
  MODIFY `password_hash` varchar(225) NULL,
  ADD COLUMN `year_of_study` tinyint unsigned NULL AFTER `major_id`,
  ADD COLUMN `role` enum('student','moderator','admin') NOT NULL DEFAULT 'student',
  ADD COLUMN `status` enum('active','suspended') NOT NULL DEFAULT 'active',
  ADD COLUMN `email_verified_at` datetime NULL,
  ADD CONSTRAINT `students_year_of_study_chk` CHECK (`year_of_study` BETWEEN 1 AND 5);

-- Semesters: calendar dates and number of teaching weeks. Filled with the usual IUS pattern
-- below; correct them per semester if the official calendar differs.
ALTER TABLE `semesters`
  ADD COLUMN `starts_on` date NULL,
  ADD COLUMN `ends_on` date NULL,
  ADD COLUMN `week_count` tinyint unsigned NULL;

UPDATE `semesters`
SET
  `starts_on` = CASE `semester_name`
    WHEN 'Fall' THEN CONCAT(LEFT(`academic_year`, 4), '-10-01')
    WHEN 'Spring' THEN CONCAT(RIGHT(`academic_year`, 4), '-02-16')
    WHEN 'Summer' THEN CONCAT(RIGHT(`academic_year`, 4), '-07-01')
  END,
  `ends_on` = CASE `semester_name`
    WHEN 'Fall' THEN CONCAT(RIGHT(`academic_year`, 4), '-01-31')
    WHEN 'Spring' THEN CONCAT(RIGHT(`academic_year`, 4), '-06-30')
    WHEN 'Summer' THEN CONCAT(RIGHT(`academic_year`, 4), '-09-15')
  END,
  `week_count` = CASE `semester_name` WHEN 'Fall' THEN 15 WHEN 'Spring' THEN 14 WHEN 'Summer' THEN 6 END
WHERE `starts_on` IS NULL
  AND `semester_name` IN ('Fall', 'Spring', 'Summer')
  AND `academic_year` REGEXP '^[0-9]{4}/[0-9]{4}$';

-- Notes: teaching week, original file name and size, and visibility
-- ("hidden" by a moderator, "removed" by the author; neither is shown).
-- file_path holds the private storage key; file_type the MIME type.
ALTER TABLE `notes`
  ADD COLUMN `file_name` varchar(255) NOT NULL DEFAULT '' AFTER `file_type`,
  ADD COLUMN `file_size` int unsigned NOT NULL DEFAULT 0 AFTER `file_name`,
  ADD COLUMN `week_number` tinyint unsigned NOT NULL AFTER `offering_id`,
  ADD COLUMN `visibility` enum('visible','hidden','removed') NOT NULL DEFAULT 'visible',
  ADD COLUMN `updated_at` datetime NULL,
  ADD KEY `notes_offering_week` (`offering_id`, `week_number`, `visibility`);

-- One like per student and note.
ALTER TABLE `note_likes`
  ADD UNIQUE KEY `note_likes_once` (`note_id`, `student_id`);

-- Questions belong to a course (FAQ entry or discussion question). The `question` column
-- holds the question itself (the title); `details` holds the optional longer text.
ALTER TABLE `questions`
  MODIFY `note_id` int NULL,
  ADD COLUMN `course_id` int NULL AFTER `note_id`,
  ADD COLUMN `offering_id` int NULL AFTER `course_id`,
  ADD COLUMN `kind` enum('faq','discussion') NOT NULL DEFAULT 'discussion' AFTER `offering_id`,
  ADD COLUMN `details` text NULL AFTER `question`,
  ADD COLUMN `accepted_answer_id` int NULL,
  ADD COLUMN `promoted_at` datetime NULL,
  ADD COLUMN `promoted_by` int NULL,
  ADD COLUMN `visibility` enum('visible','hidden','removed') NOT NULL DEFAULT 'visible',
  ADD COLUMN `updated_at` datetime NULL,
  ADD KEY `questions_course_kind` (`course_id`, `kind`, `visibility`),
  ADD CONSTRAINT `questions_course_fk` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`),
  ADD CONSTRAINT `questions_offering_fk` FOREIGN KEY (`offering_id`) REFERENCES `course_offerings` (`offering_id`),
  ADD CONSTRAINT `questions_promoted_by_fk` FOREIGN KEY (`promoted_by`) REFERENCES `students` (`student_id`);

-- Questions asked about a note before this change belong to that note's course.
UPDATE `questions` AS q
  JOIN `notes` AS n ON n.`note_id` = q.`note_id`
  JOIN `course_offerings` AS o ON o.`offering_id` = n.`offering_id`
SET q.`course_id` = o.`course_id`, q.`offering_id` = n.`offering_id`
WHERE q.`course_id` IS NULL;

-- Answers: fix the author foreign key, add semester tag and visibility.
ALTER TABLE `answers` DROP FOREIGN KEY `answers_ibfk_2`;

ALTER TABLE `answers`
  ADD COLUMN `offering_id` int NULL AFTER `student_id`,
  ADD COLUMN `visibility` enum('visible','hidden','removed') NOT NULL DEFAULT 'visible',
  ADD COLUMN `updated_at` datetime NULL,
  ADD CONSTRAINT `answers_ibfk_2` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`),
  ADD CONSTRAINT `answers_offering_fk` FOREIGN KEY (`offering_id`) REFERENCES `course_offerings` (`offering_id`);

ALTER TABLE `questions`
  ADD CONSTRAINT `questions_accepted_answer_fk` FOREIGN KEY (`accepted_answer_id`)
    REFERENCES `answers` (`answer_id`) ON DELETE SET NULL;

-- Replies to answers (one level deep).
CREATE TABLE `replies` (
  `reply_id` int NOT NULL AUTO_INCREMENT,
  `answer_id` int NOT NULL,
  `student_id` int NOT NULL,
  `reply_text` text NOT NULL,
  `visibility` enum('visible','hidden','removed') NOT NULL DEFAULT 'visible',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NULL,
  PRIMARY KEY (`reply_id`),
  KEY `replies_answer` (`answer_id`, `visibility`),
  KEY `replies_student` (`student_id`),
  CONSTRAINT `replies_answer_fk` FOREIGN KEY (`answer_id`) REFERENCES `answers` (`answer_id`),
  CONSTRAINT `replies_student_fk` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Upvotes on questions, answers and replies, built like note_likes: one per student.
CREATE TABLE `question_likes` (
  `like_id` int NOT NULL AUTO_INCREMENT,
  `question_id` int NOT NULL,
  `student_id` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`like_id`),
  UNIQUE KEY `question_likes_once` (`question_id`, `student_id`),
  KEY `question_likes_student` (`student_id`),
  CONSTRAINT `question_likes_question_fk` FOREIGN KEY (`question_id`) REFERENCES `questions` (`question_id`),
  CONSTRAINT `question_likes_student_fk` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `answer_likes` (
  `like_id` int NOT NULL AUTO_INCREMENT,
  `answer_id` int NOT NULL,
  `student_id` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`like_id`),
  UNIQUE KEY `answer_likes_once` (`answer_id`, `student_id`),
  KEY `answer_likes_student` (`student_id`),
  CONSTRAINT `answer_likes_answer_fk` FOREIGN KEY (`answer_id`) REFERENCES `answers` (`answer_id`),
  CONSTRAINT `answer_likes_student_fk` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `reply_likes` (
  `like_id` int NOT NULL AUTO_INCREMENT,
  `reply_id` int NOT NULL,
  `student_id` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`like_id`),
  UNIQUE KEY `reply_likes_once` (`reply_id`, `student_id`),
  KEY `reply_likes_student` (`student_id`),
  CONSTRAINT `reply_likes_reply_fk` FOREIGN KEY (`reply_id`) REFERENCES `replies` (`reply_id`),
  CONSTRAINT `reply_likes_student_fk` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Difficulty ratings: one 1-5 score per student, course offering and professor.
-- Only totals are ever shown to other students.
CREATE TABLE `difficulty_ratings` (
  `rating_id` int NOT NULL AUTO_INCREMENT,
  `offering_id` int NOT NULL,
  `professor_id` int NOT NULL,
  `student_id` int NOT NULL,
  `score` tinyint unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`rating_id`),
  UNIQUE KEY `difficulty_ratings_once` (`offering_id`, `professor_id`, `student_id`),
  KEY `difficulty_ratings_student` (`student_id`),
  KEY `difficulty_ratings_professor` (`professor_id`),
  CONSTRAINT `difficulty_ratings_score_chk` CHECK (`score` BETWEEN 1 AND 5),
  CONSTRAINT `difficulty_ratings_offering_fk` FOREIGN KEY (`offering_id`) REFERENCES `course_offerings` (`offering_id`),
  CONSTRAINT `difficulty_ratings_professor_fk` FOREIGN KEY (`professor_id`) REFERENCES `professors` (`professor_id`),
  CONSTRAINT `difficulty_ratings_student_fk` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Semester overview on the course Q&A page (assessment, attendance, resources, advice).
-- `sections` is a JSON array; see docs/integration/mysql.md for its format.
CREATE TABLE `course_overviews` (
  `offering_id` int NOT NULL,
  `sections` json NOT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`offering_id`),
  CONSTRAINT `course_overviews_offering_fk` FOREIGN KEY (`offering_id`) REFERENCES `course_offerings` (`offering_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
