-- Register the guided-tour feature flag (off). See the note in
-- 0014_majestic_nightcrawler.sql: new flag codes get a migration.
INSERT INTO "feature_flag" ("code") VALUES ('guided-tour') ON CONFLICT DO NOTHING;
