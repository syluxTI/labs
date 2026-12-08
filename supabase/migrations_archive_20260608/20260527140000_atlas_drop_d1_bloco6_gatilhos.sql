-- Retire Dia 1, Bloco 6 — Gatilhos & Persuasão Aplicada.
--
-- The "Gatilhos & Persuasão" bloco was the 6th of Day 1 and contained
-- 4 activities: gatilhos-aplicados, headlines, ctas, aida. The product
-- decision is to drop this bloco entirely; the former Bloco 7 ("Síntese,
-- Pacto & Carta para o Futuro") becomes the new Bloco 6.
--
-- This migration:
--   1) Drops the 4 d1-b6-* gatilhos/copy submissions + definitions.
--   2) Renames the 3 d1-b7-* activities to d1-b6-* and moves bloco_id 7 -> 6.
--
-- Safe to re-run: WHERE filters use the canonical keys and bloco_id check
-- so a second pass is a no-op.

BEGIN;

-- 1) Drop the 4 gatilhos/copy activities (submissions first, then defs).
DELETE FROM atlas.activity_submissions
 WHERE activity_key IN (
   'd1-b6-gatilhos-aplicados',
   'd1-b6-headlines',
   'd1-b6-ctas',
   'd1-b6-aida'
 );

DELETE FROM atlas.activity_definitions
 WHERE activity_key IN (
   'd1-b6-gatilhos-aplicados',
   'd1-b6-headlines',
   'd1-b6-ctas',
   'd1-b6-aida'
 );

-- 2) Rename d1-b7-* → d1-b6-* and move bloco_id 7 → 6.
-- activity_submissions has its own id PK, so UPDATE is safe (no PK conflict
-- on activity_key since it's just a value column there).
UPDATE atlas.activity_submissions
   SET activity_key = REPLACE(activity_key, 'd1-b7-', 'd1-b6-'),
       bloco_id    = 6
 WHERE day = 1
   AND activity_key LIKE 'd1-b7-%';

-- activity_definitions has activity_key as primary key. Since we just
-- deleted any prior d1-b6-* with these names above, there's no collision.
UPDATE atlas.activity_definitions
   SET activity_key = REPLACE(activity_key, 'd1-b7-', 'd1-b6-'),
       bloco_id    = 6
 WHERE day = 1
   AND activity_key LIKE 'd1-b7-%';

COMMIT;
