-- Undo 0003_profiles_following_moderation: DELETES all follows, reports and audit entries,
-- public profile IDs, "last seen" times, accepted dates and discussion locks.
-- Run with `npm run db:rollback` after taking a backup.

DROP TABLE IF EXISTS `audit_log`;
DROP TABLE IF EXISTS `reports`;
DROP TABLE IF EXISTS `course_follows`;

ALTER TABLE `questions` DROP FOREIGN KEY `questions_locked_by_fk`;

ALTER TABLE `questions`
  DROP KEY `questions_locked_by_fk`,
  DROP COLUMN `accepted_at`,
  DROP COLUMN `locked_at`,
  DROP COLUMN `locked_by`;

ALTER TABLE `students`
  DROP KEY `students_public_id`,
  DROP COLUMN `public_id`,
  DROP COLUMN `activity_seen_at`;
