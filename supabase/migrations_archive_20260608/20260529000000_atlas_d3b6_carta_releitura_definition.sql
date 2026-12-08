-- Day 3 Bloco 6 added a new aplique-agora activity `d3-b6-carta-releitura` in
-- the frontend program (src/data/atlas/program.ts) and field schema
-- (src/data/atlas/activity-fields.ts) via commit 1821625, but the matching
-- row in atlas.activity_definitions was never seeded — so titleMap is empty
-- for this key in the doc generator and the panel's completeness check
-- caps at 31/32.
--
-- Insert it at order_in_block=4 (between plano-30-dias and manifesto-final)
-- and bump the two activities that follow.

-- 1) Bump existing tail to clear position 4 + 5 for the new ordering.
update atlas.activity_definitions
   set order_in_block = 6
 where activity_key = 'd3-b6-pacto-implementacao';

update atlas.activity_definitions
   set order_in_block = 5
 where activity_key = 'd3-b6-manifesto-final';

-- 2) Insert the new activity definition. system_prompt left null — the
-- atlas-dia-output edge function uses a centralized brief from
-- ACTIVITY_BRIEFS, so a per-activity processor prompt isn't needed.
insert into atlas.activity_definitions
  (activity_key, day, bloco_id, order_in_block, title, kind, system_prompt)
values
  ('d3-b6-carta-releitura', 3, 6, 4,
   'Carta de Releitura — O Que Mudou nos 3 Dias',
   'aplique_agora', null)
on conflict (activity_key) do update
   set day = excluded.day,
       bloco_id = excluded.bloco_id,
       order_in_block = excluded.order_in_block,
       title = excluded.title,
       kind = excluded.kind;
