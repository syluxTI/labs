-- BRL-66 — Exemplos de ferramentas / vídeo-aulas por ação no Planejamento
--
-- O consultor anexa, por ação de execução (execucoes) do cronograma de implementação,
-- materiais opcionais que o cliente vê na página de Planejamento:
--   - vídeo-aula da trilha (Panda) que toca embutido inline
--   - link/exemplo externo (vídeo da internet ou qualquer exemplo de ferramenta)
--
-- Guardamos numa coluna jsonb separada (não alteramos execucoes, que é indexada por
-- planning_progress e vanguard.kr_evidence_review.action_index). Formato — espelha
-- planning_progress, chaveado por índice:
--   { "<faseIndex>": { "<actionIndex>": [ { tipo, title, aula_id?, panda_video_url?, url?, description? } ] } }

ALTER TABLE public.consulting_sessions
  ADD COLUMN IF NOT EXISTS implementation_timeline_tools jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.consulting_sessions.implementation_timeline_tools IS
  'BRL-66: materiais (vídeo-aulas da trilha / links externos) anexados pelo consultor por ação do cronograma. Chaveado por faseIndex -> actionIndex -> PlanningActionTool[].';
