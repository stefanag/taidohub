-- Register the grading-events feature flag (off). See the note in
-- 0014_majestic_nightcrawler.sql: new flag codes get a migration.
INSERT INTO "feature_flag" ("code") VALUES ('grading-events') ON CONFLICT DO NOTHING;
