-- Academia — "Liberar para o aluno" volta a liberar.
--
-- O botão da tela Admin › Relatórios chama `aprovar_relatorio_diagnostico`, que
-- grava `relatorio_status = 'approved'`. Mas desde 20260827140000 a leitura do
-- aluno (`meu_relatorio_diagnostico`) exigia TAMBÉM o horário da devolutiva ter
-- passado. Na prática a equipe clicava em liberar, via o selo "liberado", e o
-- aluno continuava sem relatório até a reunião — o botão parecia quebrado.
--
-- Decisão da equipe (2026-09-15): quem decide quando o aluno vê o relatório é a
-- pessoa que clica em liberar, não o relógio da reunião. Se o professor quiser
-- apresentar antes de o aluno ler, basta liberar depois da conversa.
--
-- O QUE NÃO MUDA: a TRILHA. Ela continua atrás do carimbo `trilha_aberta_em`,
-- que `abrir_trilha_se_puder()` só escreve com relatório aprovado E devolutiva
-- realizada (20260901230000). `devolutiva_realizada()` segue existindo e sendo
-- usada por lá e por `minha_jornada()`.

CREATE OR REPLACE FUNCTION academia.meu_relatorio_diagnostico()
 RETURNS TABLE(sessao_id uuid, relatorio jsonb, aprovada_em timestamptz, overall_score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT s.id, s.relatorio, s.relatorio_approved_at, s.overall_score
    FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = academia.my_matricula_id()
     AND s.relatorio_status = 'approved'
     AND s.relatorio IS NOT NULL
   ORDER BY s.completed_at DESC NULLS LAST
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_relatorio_diagnostico() TO authenticated;

COMMENT ON FUNCTION academia.meu_relatorio_diagnostico() IS
  'O relatório do aluno assim que a equipe o libera (aprova). Não depende mais '
  'da devolutiva ter acontecido — ver 20260915120000. Reabrir ou editar derruba '
  'para rascunho e o relatório some de novo para o aluno.';
