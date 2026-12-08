-- Academia — o relatório do diagnóstico: IA rascunha, consultor aprova, aluno lê.
--
-- O aluno responde 50 afirmações e o banco calcula a nota de cada pilar
-- (`diagnostico_bloco_scores`). Falta o que dá sentido a isso: um relatório que
-- alguém do time lê ANTES do aluno.
--
-- O desenho não é novo aqui — é o mesmo das atas da devolutiva, em
-- 20260814220000: `<coisa>` + `<coisa>_original` + status em
-- generating/draft/approved/failed, aprovação por staff e leitura do aluno só
-- do que foi aprovado. Repetir o padrão é de propósito: quem entende um dos
-- dois fluxos entende o outro, e a regra de "IA não publica sozinha" fica
-- escrita no mesmo lugar das duas vezes.
--
-- NOME: `relatorio`, e não `devolutiva`. Neste produto "devolutiva" já é a
-- REUNIÃO de uma hora com o consultor — `academia.minha_devolutiva()` existe
-- desde 20260814120000 e devolve o agendamento. Usar a mesma palavra para o
-- relatório do diagnóstico faria as duas coisas se confundirem no código e na
-- tela, ainda mais porque uma leva à outra.

ALTER TABLE academia.diagnostico_sessoes
  -- O relatório entregue, já com as correções de quem revisou.
  ADD COLUMN IF NOT EXISTS relatorio              jsonb,
  -- O que a IA escreveu, intocado. É o que permite dizer depois o que o
  -- consultor mudou — mesmo papel do `report_diffs` do Vanguard, sem tabela
  -- nova para manter.
  ADD COLUMN IF NOT EXISTS relatorio_original     jsonb,
  ADD COLUMN IF NOT EXISTS relatorio_status       text,
  ADD COLUMN IF NOT EXISTS relatorio_generated_at timestamptz,
  ADD COLUMN IF NOT EXISTS relatorio_approved_at  timestamptz,
  ADD COLUMN IF NOT EXISTS relatorio_approved_by  uuid REFERENCES auth.users(id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_academia_sessoes_relatorio_status'
  ) THEN
    ALTER TABLE academia.diagnostico_sessoes
      ADD CONSTRAINT ck_academia_sessoes_relatorio_status
      CHECK (relatorio_status IS NULL
             OR relatorio_status IN ('generating','draft','approved','failed'));
  END IF;
END;
$$;

COMMENT ON COLUMN academia.diagnostico_sessoes.relatorio_status IS
  'draft = escrito pela IA, invisível ao aluno. approved = alguém do time leu e '
  'liberou. generating/failed existem para a tela nunca mentir sobre o que está '
  'acontecendo — sem eles, uma geração travada parece "sem relatório".';

-- A fila de revisão: sessão concluída sem relatório aprovado. Índice parcial
-- porque a tela do consultor pergunta exatamente isso, e a tabela cresce com
-- cada aluno que responde.
CREATE INDEX IF NOT EXISTS academia_sessoes_relatorio_pendente_idx
  ON academia.diagnostico_sessoes (completed_at DESC)
  WHERE status = 'concluido'
    AND (relatorio_status IS NULL OR relatorio_status <> 'approved');

-- ============================================================================
-- O que o aluno enxerga
-- ============================================================================

-- Só o relatório aprovado, e só o dele.
--
-- Mesma regra da ata, e pelo mesmo motivo: é texto escrito por IA sobre o
-- negócio do aluno. O rascunho não existe para ele — nem como "em análise",
-- porque isso cobraria uma espera que ele não pode resolver.
CREATE OR REPLACE FUNCTION academia.meu_relatorio_diagnostico()
 RETURNS TABLE(
   sessao_id uuid, relatorio jsonb, aprovada_em timestamptz, overall_score numeric
 )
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

-- ============================================================================
-- O que o time faz
-- ============================================================================

-- A fila de revisão, com o que a tela precisa para listar sem N+1.
CREATE OR REPLACE FUNCTION academia.staff_relatorios_para_revisar()
 RETURNS TABLE(
   sessao_id       uuid,
   matricula_id    uuid,
   aluno_nome      text,
   empresa_nome    text,
   concluido_em    timestamptz,
   overall_score   numeric,
   maturity_level  text,
   relatorio       jsonb,
   status          text,
   gerado_em       timestamptz
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT s.id, s.matricula_id,
         COALESCE(p.full_name, p.email, 'Aluno'),
         COALESCE(c.name, 'Empresa'),
         s.completed_at, s.overall_score, s.maturity_level,
         s.relatorio, COALESCE(s.relatorio_status, 'pendente'), s.relatorio_generated_at
    FROM academia.diagnostico_sessoes s
    LEFT JOIN public.profiles p ON p.id = s.user_id
    LEFT JOIN public.companies c ON c.id = s.company_id
   WHERE academia.is_staff()
     AND s.status = 'concluido'
   ORDER BY (s.relatorio_status IS DISTINCT FROM 'approved') DESC,
            s.completed_at DESC NULLS LAST;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_relatorios_para_revisar() TO authenticated;

COMMENT ON FUNCTION academia.staff_relatorios_para_revisar IS
  'Fila de revisão. O que falta aprovar vem primeiro — o resto é histórico.';

-- Salvar edição derruba para rascunho.
--
-- Sem isso, o consultor poderia editar um relatório JÁ APROVADO e o aluno
-- veria o texto mudar por baixo, sem ninguém ter aprovado a mudança.
CREATE OR REPLACE FUNCTION academia.salvar_relatorio_diagnostico(p_sessao_id uuid, p_relatorio jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode editar o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio = p_relatorio,
         relatorio_status = 'draft',
         relatorio_approved_at = NULL,
         relatorio_approved_by = NULL
   WHERE id = p_sessao_id;
END;
$$;

CREATE OR REPLACE FUNCTION academia.aprovar_relatorio_diagnostico(
  p_sessao_id uuid,
  p_relatorio jsonb DEFAULT NULL
) RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode aprovar o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio = COALESCE(p_relatorio, relatorio),
         relatorio_status = 'approved',
         relatorio_approved_at = now(),
         relatorio_approved_by = auth.uid()
   WHERE id = p_sessao_id
     AND COALESCE(p_relatorio, relatorio) IS NOT NULL
  RETURNING matricula_id INTO v_matricula;

  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Sessão sem relatório para aprovar';
  END IF;

  PERFORM academia.log_evento(
    v_matricula, 'relatorio_diagnostico_aprovado', 'diagnostico_sessoes', p_sessao_id, '{}'::jsonb);
END;
$$;

-- Reabrir tira da frente do aluno enquanto o time ajusta.
CREATE OR REPLACE FUNCTION academia.reabrir_relatorio_diagnostico(p_sessao_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode reabrir o relatório';
  END IF;

  UPDATE academia.diagnostico_sessoes
     SET relatorio_status = 'draft',
         relatorio_approved_at = NULL,
         relatorio_approved_by = NULL
   WHERE id = p_sessao_id;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.salvar_relatorio_diagnostico(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.aprovar_relatorio_diagnostico(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION academia.reabrir_relatorio_diagnostico(uuid) TO authenticated;
