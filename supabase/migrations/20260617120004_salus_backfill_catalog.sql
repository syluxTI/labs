-- Backfill the Salus runtime catalog from Atlas.
--
-- Why: the interactive exercises render through SalusActivity → for generic
-- `aplique_agora`/`ia_na_pratica`/`revisor` activities the component reads the
-- catalog row from salus.activity_definitions (kind, title, system_prompt).
-- Without that row the activity collapses and the user sees only the empty
-- "Sua vez — Exercício interativo" card. The catalog was seeded directly in
-- production for Atlas (it predates the squashed baseline and is NOT in any
-- repo migration), so the Salus clone started with an empty catalog.
--
-- This copies every Atlas catalog row into Salus, rewriting the atlas->salus
-- brand token in the key (so sentinels like 'atlas-dia-output' become
-- 'salus-dia-output'), the title, and the system_prompt. It runs against
-- whatever atlas.activity_definitions contains at apply time — fully populated
-- in prod, empty locally (harmless 0-row no-op). Idempotent via the PK.

INSERT INTO salus.activity_definitions
  (activity_key, created_at, updated_at, kind, day, bloco_id, order_in_block, title, system_prompt)
SELECT
  replace(activity_key, 'atlas', 'salus'),
  created_at,
  updated_at,
  kind,
  day,
  bloco_id,
  order_in_block,
  replace(replace(title, 'Atlas', 'Salus'), 'atlas', 'salus'),
  replace(replace(system_prompt, 'Atlas', 'Salus'), 'atlas', 'salus')
FROM atlas.activity_definitions
ON CONFLICT (activity_key) DO NOTHING;

-- Singleton program_state row so admins can toggle module/tool/essenciais
-- unlocks (toggle_* functions UPDATE this row) and the realtime UPDATE fires.
-- Starts fully locked — the Salus cohort unlocks content on its own cadence.
INSERT INTO salus.program_state (unlocked_modules, unlocked_tools, blocked_essenciais)
SELECT '{}'::int[], '{}'::int[], '{}'::int[]
WHERE NOT EXISTS (SELECT 1 FROM salus.program_state);
