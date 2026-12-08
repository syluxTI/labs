-- Dedup + guarda para core.subcriterio_scores (linhas do dono duplicadas).
--
-- BUG: o índice único (cycle_id, pilar, subcriterio, respondent_kind, respondent_id)
-- tratava respondent_id NULL (o DONO) como DISTINTO — comportamento padrão do Postgres.
-- Por isso o upsert do core-score-pilar nunca deduplicava a linha do dono: cada
-- re-scoring INSERIA uma nova, e a média do pilar passava a somar notas duplicadas/
-- obsoletas (ex.: operacao.eficiencia = 1.7 em vez de 2.0). Líderes/documentos não
-- eram afetados (respondent_id não-nulo → o upsert deduplicava).
--
-- O core-score-pilar agora faz delete-then-insert por (cycle, pilar). Esta migration
-- (1) limpa o acúmulo histórico e (2) endurece a constraint para NULLS NOT DISTINCT,
-- de forma que a linha do dono não possa mais duplicar por nenhum caminho.

-- 1. Mantém apenas a pontuação MAIS RECENTE por (ciclo, pilar, subcritério, respondente).
DELETE FROM core.subcriterio_scores s
USING (
  SELECT id, row_number() OVER (
    PARTITION BY cycle_id, pilar, subcriterio, respondent_kind, respondent_id
    ORDER BY scored_at DESC, id DESC
  ) AS rn
  FROM core.subcriterio_scores
) d
WHERE s.id = d.id AND d.rn > 1;

-- 2. Recria a constraint única como NULLS NOT DISTINCT (Postgres 15+).
--    Idempotente: derruba tanto o nome antigo (auto-gerado) quanto o novo antes de criar.
ALTER TABLE core.subcriterio_scores
  DROP CONSTRAINT IF EXISTS subcriterio_scores_cycle_id_pilar_subcriterio_respondent_ki_key;
ALTER TABLE core.subcriterio_scores
  DROP CONSTRAINT IF EXISTS subcriterio_scores_cycle_pilar_sub_resp_uniq;
ALTER TABLE core.subcriterio_scores
  ADD CONSTRAINT subcriterio_scores_cycle_pilar_sub_resp_uniq
  UNIQUE NULLS NOT DISTINCT (cycle_id, pilar, subcriterio, respondent_kind, respondent_id);
