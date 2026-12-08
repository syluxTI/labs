-- Atlas Planejamento — capstone "Plano de 30 Dias dos 3 Dias Focus".
-- Mirrors the Maestro Planejamento sentinel pattern (activity_key='maestro-
-- planejamento', day=0, bloco_id=0). The edge function `atlas-planejamento`
-- writes one sentinel row per generation to atlas.activity_submissions.
--
-- No FK enforces a matching definition row, so this insert is optional —
-- but having the definition keeps admin tooling that lists every Atlas
-- activity_key honest, and the title here is what UIs render when they
-- want to label the capstone (vs the raw activity_key).

-- kind='output_doc' is the existing slot for sentinel/document rows; the
-- check constraint accepts it and the prompt_required constraint demands a
-- non-null system_prompt. The actual prompts live in the edge function;
-- this column just points there.
insert into atlas.activity_definitions
  (activity_key, day, bloco_id, order_in_block, title, kind, system_prompt)
values
  -- (day=0, bloco_id=0, order_in_block=1) — slot 0 is taken by
  -- 'atlas-dia-output'. The unique constraint on (day, bloco_id, order_in_block)
  -- forces us to a distinct position even though both are sentinel rows.
  ('atlas-planejamento', 0, 0, 1,
   'Plano de 30 Dias Consolidado — 3 Dias Focus',
   'output_doc',
   'Prompts mantidos em supabase/functions/atlas-planejamento/index.ts (3 chamadas Sonnet: frame + plan + ops).')
on conflict (activity_key) do update
   set day = excluded.day,
       bloco_id = excluded.bloco_id,
       order_in_block = excluded.order_in_block,
       title = excluded.title,
       kind = excluded.kind,
       system_prompt = excluded.system_prompt;
