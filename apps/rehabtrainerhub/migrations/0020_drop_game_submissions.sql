-- The Hub lists official games from R2 only. Children come first so foreign keys never block a drop.
-- IF EXISTS covers tables that only the production database has, left by an early submission pipeline.
DROP TABLE IF EXISTS game_review_issue_jobs;
DROP TABLE IF EXISTS game_review_issues;
DROP TABLE IF EXISTS game_scan_findings;
DROP TABLE IF EXISTS game_release_files;
DROP TABLE IF EXISTS game_runs;
DROP TABLE IF EXISTS game_run_sessions;
DROP TABLE IF EXISTS game_platform_notifications;
DROP TABLE IF EXISTS game_platform_reports;
DROP TABLE IF EXISTS game_validation_overrides;
DROP TABLE IF EXISTS game_review_requests;
DROP TABLE IF EXISTS game_scan_reports;
DROP TABLE IF EXISTS game_validation_findings;
DROP TABLE IF EXISTS game_scan_runs;
DROP TABLE IF EXISTS game_submission_files;
DROP TABLE IF EXISTS game_releases;
DROP TABLE IF EXISTS game_submissions;
DROP TABLE IF EXISTS developer_games;
