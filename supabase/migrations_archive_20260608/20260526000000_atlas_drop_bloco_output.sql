-- Retire the per-bloco output document.
--
-- The atlas-bloco-output edge function and its sentinel rows in
-- atlas.activity_submissions are being replaced by atlas-dia-output (one
-- consolidated document per DAY, including a 30-day plan divided into
-- 4 weeks). All previously generated per-bloco documents are dropped here so
-- the UI no longer surfaces them.
--
-- The activity_definitions sentinel row for 'atlas-bloco-output' is renamed
-- to 'atlas-dia-output' so the new edge function has a catalog entry too.

-- 1) Drop all generated per-bloco output rows.
DELETE FROM atlas.activity_submissions
 WHERE activity_key = 'atlas-bloco-output';

-- 2) Move the sentinel definition over. activity_key is the table's primary
--    key; we delete the old + insert the new in a single transaction so the
--    UI's defs query keeps returning a row labelled "Documento de saída do dia".
DELETE FROM atlas.activity_definitions
 WHERE activity_key = 'atlas-bloco-output';

INSERT INTO atlas.activity_definitions
  (activity_key, day, bloco_id, order_in_block, title, system_prompt, kind)
VALUES
  ('atlas-dia-output', 0, 0, 0,
   'Documento consolidado do dia',
   'Sentinel row. The atlas-dia-output edge function ignores this prompt and uses its own hardcoded one.',
   'output_doc')
ON CONFLICT (activity_key) DO NOTHING;
