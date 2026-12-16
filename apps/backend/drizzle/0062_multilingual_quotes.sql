-- Quotes in three languages (docs/superpowers/plans/2026-12-16-multilingual-quotes.md).
-- Until now a quote was one row per language (lang, text, source). From now on one row
-- holds a quote in Swedish, English and Finnish (text_sv/en/fi, source_sv/en/fi).
--
-- 1. Club quotes are deleted (decision 7). So are the stored-file rows of their private
--    backgrounds; the bytes stay on the file area as unreferenced files.
-- 2. Every system quote gets its own text and source in the column of its language.
-- 3. The three standard quotes of 0059, three rows each, are merged by their fixed ids
--    into the first row of each group that still exists. A background on a merged row
--    is kept when the remaining row has none, else its file row is deleted too.
-- 4. A system quote still missing a language (one a sysadmin added in a single language,
--    or a group missing a row) gets its own text there, so the texts can become required.
--    Missing sources stay empty: the card falls back to another language's source.

-- 1. Club quotes, and their background file rows.
DELETE FROM "stored_files"
WHERE "id" IN (
  SELECT "background_file_id" FROM "quotes"
  WHERE "organisation_id" IS NOT NULL AND "background_file_id" IS NOT NULL
);--> statement-breakpoint
DELETE FROM "quotes" WHERE "organisation_id" IS NOT NULL;--> statement-breakpoint

-- 2. Each system row's text and source in its own language's column.
UPDATE "quotes" SET
  "text_sv" = CASE WHEN "lang" = 'sv' THEN "text" END,
  "text_en" = CASE WHEN "lang" = 'en' THEN "text" END,
  "text_fi" = CASE WHEN "lang" = 'fi' THEN "text" END,
  "source_sv" = CASE WHEN "lang" = 'sv' THEN "source" END,
  "source_en" = CASE WHEN "lang" = 'en' THEN "source" END,
  "source_fi" = CASE WHEN "lang" = 'fi' THEN "source" END;--> statement-breakpoint

-- 3. Merge the standard quotes of 0059: group, preference (sv, en, fi), row id.
CREATE TEMPORARY TABLE "quote_merge" ("grp" int, "pos" int, "id" uuid);--> statement-breakpoint
INSERT INTO "quote_merge" VALUES
  (1, 1, '9cecd6b1-0254-5be4-8c16-9b56d183ce71'),
  (1, 2, 'f9ed5861-ba27-526b-9885-fe1ac9f4e168'),
  (1, 3, 'd71e079c-3174-5994-91e8-6dbcb8314fac'),
  (2, 1, '0c6f5e1c-4999-5177-8195-98809e9b0c44'),
  (2, 2, '6c1048e6-52ed-53f5-a1fc-ea44fea94812'),
  (2, 3, 'f41cc6c8-420f-5556-ade6-10caa53cd53a'),
  (3, 1, '1b989a70-5b10-5883-bd8c-2b3e488da720'),
  (3, 2, 'b46e09d5-ebaa-5d5d-be22-a903e70cc033'),
  (3, 3, '4829b4e8-3944-5eae-9615-62bb61fcdc15');--> statement-breakpoint
-- The rows of each group that still exist; the first one is kept.
CREATE TEMPORARY TABLE "quote_group" AS
SELECT m."grp", m."pos", q.*,
  (m."pos" = MIN(m."pos") OVER (PARTITION BY m."grp")) AS "keeper"
FROM "quote_merge" m JOIN "quotes" q ON q."id" = m."id";--> statement-breakpoint
UPDATE "quotes" q SET
  "text_sv" = g."text_sv",
  "text_en" = g."text_en",
  "text_fi" = g."text_fi",
  "source_sv" = g."source_sv",
  "source_en" = g."source_en",
  "source_fi" = g."source_fi",
  "original_text" = COALESCE(q."original_text", g."original_text"),
  "background_file_id" = COALESCE(q."background_file_id", g."background_file_id"),
  "updated_at" = now()
FROM (
  SELECT "grp",
    MAX("text_sv") AS "text_sv", MAX("text_en") AS "text_en", MAX("text_fi") AS "text_fi",
    MAX("source_sv") AS "source_sv", MAX("source_en") AS "source_en",
    MAX("source_fi") AS "source_fi", MAX("original_text") AS "original_text",
    (ARRAY_AGG("background_file_id" ORDER BY "pos")
      FILTER (WHERE "background_file_id" IS NOT NULL))[1] AS "background_file_id"
  FROM "quote_group" GROUP BY "grp"
) g
WHERE q."id" IN (SELECT "id" FROM "quote_group" WHERE "keeper" AND "grp" = g."grp");--> statement-breakpoint
-- The merged rows go, and so do their background file rows unless the kept row took one.
DELETE FROM "stored_files"
WHERE "id" IN (
  SELECT g."background_file_id" FROM "quote_group" g
  WHERE NOT g."keeper" AND g."background_file_id" IS NOT NULL
)
AND "id" NOT IN (
  SELECT "background_file_id" FROM "quotes"
  WHERE "id" IN (SELECT "id" FROM "quote_group" WHERE "keeper")
    AND "background_file_id" IS NOT NULL
);--> statement-breakpoint
DELETE FROM "quotes" WHERE "id" IN (SELECT "id" FROM "quote_group" WHERE NOT "keeper");--> statement-breakpoint
DROP TABLE "quote_group";--> statement-breakpoint
DROP TABLE "quote_merge";--> statement-breakpoint

-- 4. Any language still missing gets the quote's own text.
UPDATE "quotes" SET
  "text_sv" = COALESCE("text_sv", "text"),
  "text_en" = COALESCE("text_en", "text"),
  "text_fi" = COALESCE("text_fi", "text")
WHERE "text_sv" IS NULL OR "text_en" IS NULL OR "text_fi" IS NULL;
