-- Atlas: per-bloco output document storage.
--
-- The bloco-output edge function writes one row into atlas.activity_submissions
-- per generation, keyed by activity_key='atlas-bloco-output' + (day, bloco_id).
-- The submissions table has an FK to activity_definitions(activity_key), so we
-- must register a definition row for this sentinel key before any insert.
--
-- The existing kind CHECK constraint allows only ('aplique_agora',
-- 'ia_na_pratica', 'revisor'). We extend it with a new 'output_doc' value
-- specifically for sentinels like this one (and any future per-bloco
-- consolidation flows).

ALTER TABLE atlas.activity_definitions
  DROP CONSTRAINT IF EXISTS activity_definitions_kind_check;

ALTER TABLE atlas.activity_definitions
  ADD CONSTRAINT activity_definitions_kind_check
  CHECK (kind = ANY (ARRAY['aplique_agora'::text, 'ia_na_pratica'::text, 'revisor'::text, 'output_doc'::text]));

-- The prompt_required constraint requires system_prompt for non-aplique_agora
-- kinds. output_doc rows carry their own prompt inside the edge function, so
-- the column value is irrelevant — but the constraint still demands non-null.
-- We set a brief explanatory string rather than loosening the constraint.

INSERT INTO atlas.activity_definitions
  (activity_key, kind, day, bloco_id, order_in_block, title, system_prompt)
VALUES (
  'atlas-bloco-output',
  'output_doc',
  0,
  0,
  0,
  'Documento de saída do bloco',
  'Sentinel row. The atlas-bloco-output edge function ignores this prompt and uses its own hardcoded one.'
)
ON CONFLICT (activity_key) DO NOTHING;

-- Defensive index — the edge function reads back the most recent sentinel by
-- (user_id, day, bloco_id, activity_key). If the existing PK + uniqueness
-- doesn't cover this lookup pattern this index speeds it up; it's idempotent.
CREATE INDEX IF NOT EXISTS activity_submissions_user_day_bloco_key_idx
  ON atlas.activity_submissions (user_id, day, bloco_id, activity_key, created_at DESC);
