-- Register the offline-protocols feature flag (off). See the note in
-- 0014_majestic_nightcrawler.sql: new flag codes get a migration.
INSERT INTO "feature_flag" ("code") VALUES ('offline-protocols') ON CONFLICT DO NOTHING;
