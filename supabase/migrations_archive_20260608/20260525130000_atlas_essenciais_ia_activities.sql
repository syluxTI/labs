-- Atlas: Essenciais de IA module — register the 2 LLM-backed prompt activities.
--
-- Essenciais de IA is the introductory module placed at day=0 (always
-- unlocked, ahead of Day 1 of Focus 2026). It contains exactly two
-- AI-scored activities ported verbatim from Maestro: the student writes a
-- prompt and Anthropic returns score + per-element feedback + AI response.
--
-- Both activities are kind='ia_na_pratica' (LLM-backed). The canonical
-- system_prompt lives inside the atlas-activity-prompt-{initial,estruturado}
-- edge functions; the placeholder below exists only to satisfy the
-- activity_definitions_prompt_required CHECK (kind != aplique_agora must
-- have a non-null system_prompt).

INSERT INTO atlas.activity_definitions
  (activity_key, kind, day, bloco_id, order_in_block, title, system_prompt)
VALUES
  ('bloco-1-prompt-inicial', 'ia_na_pratica', 0, 1, 1,
   'Prompt inicial — diagnóstico antes da teoria',
   'Sentinel. The atlas-activity-prompt-initial edge function carries the canonical prompt.'),
  ('bloco-1-prompt-estruturado', 'ia_na_pratica', 0, 3, 1,
   'Prompt estruturado — aplicando os 5 elementos',
   'Sentinel. The atlas-activity-prompt-estruturado edge function carries the canonical prompt.')
ON CONFLICT (activity_key) DO NOTHING;
