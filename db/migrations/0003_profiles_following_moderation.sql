-- FENSpace milestone 4: public profiles, course following, activity, reports, moderation and
-- the audit log. Approved by the team on 2026-12-22 ("start with everything at once").
--   * students: public_id (random ID for profile URLs, so account numbers stay private) and
--     activity_seen_at (when the student last opened Home, for "New" markers).
--   * questions: accepted_at (for "your answer was accepted"), locked_at and locked_by
--     (a moderator locked the discussion: no new answers or replies).
--   * New tables: course_follows, reports, audit_log.
-- Nothing is dropped and no existing row is deleted. Take a backup before applying this to a
-- database that matters (see docs/integration/mysql.md).
-- Undo: 0003_profiles_following_moderation.down.sql.

ALTER TABLE `students`
  ADD COLUMN `public_id` char(16) NULL,
  ADD COLUMN `activity_seen_at` datetime NULL;

UPDATE `students` SET `public_id` = LOWER(HEX(RANDOM_BYTES(8))) WHERE `public_id` IS NULL;

-- New rows get a random ID too, also when another application inserts them.
ALTER TABLE `students`
  MODIFY `public_id` char(16) NOT NULL DEFAULT (LOWER(HEX(RANDOM_BYTES(8)))),
  ADD UNIQUE KEY `students_public_id` (`public_id`);

ALTER TABLE `questions`
  ADD COLUMN `accepted_at` datetime NULL AFTER `accepted_answer_id`,
  ADD COLUMN `locked_at` datetime NULL,
  ADD COLUMN `locked_by` int NULL,
  ADD CONSTRAINT `questions_locked_by_fk` FOREIGN KEY (`locked_by`) REFERENCES `students` (`student_id`);

-- Answers accepted before this migration are dated by the answer itself.
UPDATE `questions` AS q
  JOIN `answers` AS a ON a.`answer_id` = q.`accepted_answer_id`
SET q.`accepted_at` = a.`created_at`
WHERE q.`accepted_at` IS NULL;

-- The courses a student follows (the ones they're taking); shown on Home.
CREATE TABLE `course_follows` (
  `student_id` int NOT NULL,
  `course_id` int NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`student_id`, `course_id`),
  KEY `course_follows_course` (`course_id`),
  CONSTRAINT `course_follows_student_fk` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`),
  CONSTRAINT `course_follows_course_fk` FOREIGN KEY (`course_id`) REFERENCES `courses` (`course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Reports about notes, questions, answers and replies. `open_marker` is 1 while a report is
-- open and NULL afterwards, so the unique key allows one open report per student and item.
CREATE TABLE `reports` (
  `report_id` int NOT NULL AUTO_INCREMENT,
  `target_type` enum('note','question','answer','reply') NOT NULL,
  `target_id` int NOT NULL,
  `reporter_id` int NOT NULL,
  `reason` enum('inaccurate','inappropriate','copyright','sensitive','other') NOT NULL,
  `details` varchar(500) NULL,
  `status` enum('open','resolved','dismissed') NOT NULL DEFAULT 'open',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` datetime NULL,
  `resolved_by` int NULL,
  `open_marker` tinyint GENERATED ALWAYS AS (IF(`status` = 'open', 1, NULL)) STORED,
  PRIMARY KEY (`report_id`),
  UNIQUE KEY `reports_one_open` (`target_type`, `target_id`, `reporter_id`, `open_marker`),
  KEY `reports_status` (`status`, `created_at`),
  KEY `reports_reporter` (`reporter_id`),
  CONSTRAINT `reports_reporter_fk` FOREIGN KEY (`reporter_id`) REFERENCES `students` (`student_id`),
  CONSTRAINT `reports_resolved_by_fk` FOREIGN KEY (`resolved_by`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Every privileged action (moderation, roles, suspensions, catalog edits). The site only
-- ever inserts rows. actor_id is NULL for changes made with the server command.
CREATE TABLE `audit_log` (
  `audit_id` bigint NOT NULL AUTO_INCREMENT,
  `actor_id` int NULL,
  `action` varchar(64) NOT NULL,
  `target_type` varchar(32) NOT NULL,
  `target_id` varchar(64) NOT NULL,
  `reason` varchar(500) NULL,
  `details` json NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`audit_id`),
  KEY `audit_log_target` (`target_type`, `target_id`, `action`),
  KEY `audit_log_created` (`created_at`),
  KEY `audit_log_actor` (`actor_id`),
  CONSTRAINT `audit_log_actor_fk` FOREIGN KEY (`actor_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
