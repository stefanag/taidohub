-- The system standard quotes at launch (decision 11 in
-- docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md): three Japanese
-- proverbs in sv, en and fi. organisation_id NULL = system standard quote,
-- managed by sysadmin. Fixed ids, so a re-run changes nothing.
INSERT INTO "quotes" ("id", "organisation_id", "lang", "text", "original_text", "source", "fallback_background") VALUES
  ('9cecd6b1-0254-5be4-8c16-9b56d183ce71', NULL, 'sv', 'Fall sju gånger, res dig åtta.', '七転び八起き', 'Japanskt ordspråk', 'standard'),
  ('f9ed5861-ba27-526b-9885-fe1ac9f4e168', NULL, 'en', 'Fall seven times, stand up eight.', '七転び八起き', 'Japanese proverb', 'standard'),
  ('d71e079c-3174-5994-91e8-6dbcb8314fac', NULL, 'fi', 'Kaadu seitsemän kertaa, nouse kahdeksan.', '七転び八起き', 'Japanilainen sananlasku', 'standard'),
  ('0c6f5e1c-4999-5177-8195-98809e9b0c44', NULL, 'sv', 'Att hålla i är styrka.', '継続は力なり', 'Japanskt ordspråk', 'gradient'),
  ('6c1048e6-52ed-53f5-a1fc-ea44fea94812', NULL, 'en', 'Perseverance is strength.', '継続は力なり', 'Japanese proverb', 'gradient'),
  ('f41cc6c8-420f-5556-ade6-10caa53cd53a', NULL, 'fi', 'Sinnikkyys on voimaa.', '継続は力なり', 'Japanilainen sananlasku', 'gradient'),
  ('1b989a70-5b10-5883-bd8c-2b3e488da720', NULL, 'sv', 'Glöm aldrig nybörjarens sinne.', '初心忘るべからず', 'Zeami Motokiyo', 'standard'),
  ('b46e09d5-ebaa-5d5d-be22-a903e70cc033', NULL, 'en', 'Never forget the beginner''s mind.', '初心忘るべからず', 'Zeami Motokiyo', 'standard'),
  ('4829b4e8-3944-5eae-9615-62bb61fcdc15', NULL, 'fi', 'Älä koskaan unohda aloittelijan mieltä.', '初心忘るべからず', 'Zeami Motokiyo', 'standard')
ON CONFLICT ("id") DO NOTHING;
