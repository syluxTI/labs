-- O relatório do diagnóstico só abre DEPOIS da devolutiva.
--
-- O aluno deixou de ver a prévia do resultado ao concluir o diagnóstico: nem a
-- nota geral, nem a lista de áreas da pior para a melhor. Quem interpreta o
-- resultado é o professor, na conversa — ler o próprio diagnóstico sozinho e
-- chegar na reunião com conclusões prontas é o oposto do que a devolutiva serve.
--
-- Faltava fechar o outro lado: o PDF. `meu_relatorio_diagnostico` liberava assim
-- que o time aprovava, e a aprovação costuma acontecer ANTES da reunião —
-- porque é o professor quem usa o relatório para conduzi-la. Na prática o aluno
-- baixava o documento inteiro antes da conversa, e a retirada da prévia não
-- valia de nada.
--
-- ┌─ POR QUE O PORTÃO NÃO É `status = 'completed'` ─────────────────────────┐
-- │ Parece o campo óbvio e é uma armadilha. Ninguém marca presença numa     │
-- │ reunião da Academia: quem escreve `completed` é o pipeline de           │
-- │ transcrição (`academia-fetch-meeting-artifacts`, quando a transcrição   │
-- │ fica pronta). Transcrição que não vem e trava em `not_available` é      │
-- │ problema recorrente e documentado neste repositório — e o aluno ficaria │
-- │ sem o relatório dele por causa de uma gravação que o Meet não gerou.    │
-- │                                                                         │
-- │ O portão é o HORÁRIO DA REUNIÃO TER PASSADO. Não depende de nada        │
-- │ assíncrono, é do lado do servidor, e é exatamente o que a tela promete  │
-- │ ao aluno: "fica disponível depois da devolutiva".                       │
-- └─────────────────────────────────────────────────────────────────────────┘
--
-- `session_date` e `end_time` são hora local de Brasília, então a comparação é
-- com `now() AT TIME ZONE 'America/Sao_Paulo'` — comparar com `now()` cru faria
-- a reunião "terminar" três horas depois do que terminou.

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
     AND EXISTS (
       SELECT 1
         FROM academia.meetings m
        WHERE m.matricula_id = s.matricula_id
          AND m.kind = 'devolutiva'
          -- Cancelada não conta: a conversa não aconteceu, mesmo que a data
          -- marcada já tenha passado.
          AND m.status <> 'cancelled'
          AND (m.session_date + m.end_time) < (now() AT TIME ZONE 'America/Sao_Paulo')
     )
   ORDER BY s.completed_at DESC NULLS LAST
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION academia.meu_relatorio_diagnostico() TO authenticated;

COMMENT ON FUNCTION academia.meu_relatorio_diagnostico() IS
  'O relatório aprovado do aluno, e só depois que a devolutiva já aconteceu. '
  'O portão é o horário da reunião ter passado, não o status ''completed'' — '
  'esse é escrito pelo pipeline de transcrição, que pode nunca rodar.';

-- ============================================================================
-- A devolutiva não pode sumir da tela depois de acontecer
-- ============================================================================
--
-- `minha_devolutiva` filtrava `status IN ('scheduled','confirmed')`. Quando a
-- reunião virava `completed`, ela sumia — e a página de Reuniões caía de volta
-- no calendário, oferecendo MARCAR DE NOVO uma devolutiva que já tinha
-- acontecido. A ata ia junto, porque só é renderizada quando há devolutiva.
--
-- Isso já era ruim e fica insustentável agora, que o fluxo termina em "depois
-- da reunião você baixa o relatório": o aluno seguia o passo e encontrava um
-- pedido de agendamento.
--
-- Passa a devolver qualquer devolutiva não cancelada. A ordenação prefere a que
-- ainda vai acontecer e, entre iguais, a mais próxima de agora — assim quem
-- teve uma reunião passada e já remarcou vê a próxima, não a antiga.

CREATE OR REPLACE FUNCTION academia.minha_devolutiva()
 RETURNS TABLE(
   id uuid, session_date date, start_time time without time zone,
   end_time time without time zone, status text, meeting_url text,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id, m.session_date, m.start_time, m.end_time, m.status, m.meeting_url,
         COALESCE(p.full_name, 'Consultor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.kind = 'devolutiva'
     AND m.status <> 'cancelled'
   ORDER BY
     ((m.session_date + m.end_time) >= (now() AT TIME ZONE 'America/Sao_Paulo')) DESC,
     ABS(EXTRACT(EPOCH FROM
       ((m.session_date + m.end_time) - (now() AT TIME ZONE 'America/Sao_Paulo'))))
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION academia.minha_devolutiva() TO authenticated;

COMMENT ON FUNCTION academia.minha_devolutiva() IS
  'A devolutiva do aluno — inclusive a que já aconteceu. Antes filtrava só '
  'scheduled/confirmed, e a reunião realizada sumia da tela, que voltava a '
  'oferecer agendamento.';
