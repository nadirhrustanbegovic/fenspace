-- Undo 0001_fenspace_integration: restores the schema exactly as received (including the
-- original answers.student_id foreign key), and DELETES everything stored in the new
-- tables and columns (replies, likes on Q&A, ratings, overviews, note weeks, roles...).
-- Run with `npm run db:rollback` after taking a backup. It fails, changing nothing further,
-- if a student has no password_hash or a question has no note_id: fix those rows first.

DROP TABLE IF EXISTS `course_overviews`;
DROP TABLE IF EXISTS `difficulty_ratings`;
DROP TABLE IF EXISTS `reply_likes`;
DROP TABLE IF EXISTS `answer_likes`;
DROP TABLE IF EXISTS `question_likes`;
DROP TABLE IF EXISTS `replies`;

ALTER TABLE `questions` DROP FOREIGN KEY `questions_accepted_answer_fk`;

ALTER TABLE `answers`
  DROP FOREIGN KEY `answers_offering_fk`,
  DROP FOREIGN KEY `answers_ibfk_2`;

ALTER TABLE `answers`
  DROP COLUMN `offering_id`,
  DROP COLUMN `visibility`,
  DROP COLUMN `updated_at`,
  ADD CONSTRAINT `answers_ibfk_2` FOREIGN KEY (`student_id`) REFERENCES `questions` (`student_id`);

ALTER TABLE `questions`
  DROP FOREIGN KEY `questions_course_fk`,
  DROP FOREIGN KEY `questions_offering_fk`,
  DROP FOREIGN KEY `questions_promoted_by_fk`;

ALTER TABLE `questions`
  DROP KEY `questions_course_kind`,
  DROP COLUMN `course_id`,
  DROP COLUMN `offering_id`,
  DROP COLUMN `kind`,
  DROP COLUMN `details`,
  DROP COLUMN `accepted_answer_id`,
  DROP COLUMN `promoted_at`,
  DROP COLUMN `promoted_by`,
  DROP COLUMN `visibility`,
  DROP COLUMN `updated_at`,
  MODIFY `note_id` int NOT NULL;

ALTER TABLE `note_likes` DROP KEY `note_likes_once`;

ALTER TABLE `notes`
  DROP KEY `notes_offering_week`,
  DROP COLUMN `file_name`,
  DROP COLUMN `file_size`,
  DROP COLUMN `week_number`,
  DROP COLUMN `visibility`,
  DROP COLUMN `updated_at`;

ALTER TABLE `semesters`
  DROP COLUMN `starts_on`,
  DROP COLUMN `ends_on`,
  DROP COLUMN `week_count`;

ALTER TABLE `students` DROP CHECK `students_year_of_study_chk`;

ALTER TABLE `students`
  DROP COLUMN `year_of_study`,
  DROP COLUMN `role`,
  DROP COLUMN `status`,
  DROP COLUMN `email_verified_at`,
  MODIFY `password_hash` varchar(225) NOT NULL;
