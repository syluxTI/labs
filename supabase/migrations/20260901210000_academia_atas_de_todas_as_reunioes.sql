-- Academia — atas de todas as reuniões: lista para o aluno, ata manual, e a
-- edição completa.
--
-- Parte 3, a última. Quatro coisas, e a primeira é um conserto que a parte 2b
-- acabou de tornar urgente.

-- ---------------------------------------------------------------------------
-- 1. O aluno vê UMA ata, e pode ser a errada
--
-- `minha_ata_devolutiva()` tem `LIMIT 1` com `ORDER BY session_date DESC` e NÃO
-- filtra por `kind` — apesar do nome. Enquanto só existiam 'devolutiva' e
-- 'conclusao' isso era latente. A parte 2b criou 'cs': a partir dela, a ata de
-- uma conversa de suporte, quando aprovada, PASSA A SER a "ata da devolutiva"
-- que o aluno vê, porque é a mais recente.
--
-- A função vira lista e passa a dizer de que reunião é cada ata. O `LIMIT 1`
-- sai: o aluno agora tem devolutiva, conclusão e as conversas com o CS, e
-- mostrar só a última esconderia o resto sem avisar.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.minhas_atas()
 RETURNS TABLE (
   meeting_id     uuid,
   kind           text,
   titulo         text,
   session_date   date,
   ata            jsonb,
   aprovada_em    timestamptz,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id,
         m.kind,
         m.title,
         m.session_date,
         m.ata,
         m.ata_approved_at,
         COALESCE(p.full_name, 'Professor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.ata_status = 'approved'
     AND m.ata IS NOT NULL
   ORDER BY m.session_date DESC, m.start_time DESC;
$$;

GRANT EXECUTE ON FUNCTION academia.minhas_atas() TO authenticated, service_role;

COMMENT ON FUNCTION academia.minhas_atas() IS
  'Todas as atas aprovadas do aluno, da mais recente para a mais antiga. '
  'Devolve `kind` porque a tela precisa dizer de que reunião é cada uma — sem '
  'isso a conversa com o CS aparece indistinguível da devolutiva.';

-- A antiga continua existindo e passa a FILTRAR por kind, que é o que o nome
-- dela sempre prometeu. Não é só compatibilidade: enquanto houver um chamador,
-- ela precisa estar certa.
CREATE OR REPLACE FUNCTION academia.minha_ata_devolutiva()
 RETURNS TABLE(
   meeting_id uuid, session_date date, ata jsonb, aprovada_em timestamptz,
   consultor_nome text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT m.id, m.session_date, m.ata, m.ata_approved_at,
         COALESCE(p.full_name, 'Professor BRL')
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.consultant_user_id
   WHERE m.matricula_id = academia.my_matricula_id()
     AND m.kind = 'devolutiva'
     AND m.ata_status = 'approved'
     AND m.ata IS NOT NULL
   ORDER BY m.session_date DESC
   LIMIT 1;
$$;

-- ---------------------------------------------------------------------------
-- 2. A reunião cuja transcrição nunca chegou é INVISÍVEL
--
-- `staff_atas_para_revisar()` filtra `ata_status = 'draft'`. Quando a
-- transcrição não vem, `generate-academia-ata` devolve 409 e não escreve
-- estado nenhum: `ata_status` fica NULL, e a reunião nunca aparece na fila. O
-- poller retenta a cada 5 minutos, para sempre, em silêncio.
--
-- A fila passa a trazer também essas, com a situação dita em palavras. É o que
-- o CORE já faz (`canWriteManual` em EmpresaAtasTab) e a Academia não tinha.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS academia.staff_atas_para_revisar();

CREATE FUNCTION academia.staff_atas_para_revisar()
 RETURNS TABLE (
   id                uuid,
   session_date      date,
   matricula_id      uuid,
   kind              text,
   titulo            text,
   aluno_nome        text,
   ata               jsonb,
   ata_status        text,
   transcript_status text,
   -- 'rascunho'        = a IA escreveu, falta revisar
   -- 'sem_transcricao' = a reunião passou e não virá transcrição: ata na mão
   situacao          text
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode revisar atas';
  END IF;

  RETURN QUERY
  SELECT m.id, m.session_date, m.matricula_id, m.kind, m.title,
         p.full_name, m.ata, m.ata_status, m.transcript_status,
         CASE WHEN m.ata_status = 'draft' THEN 'rascunho' ELSE 'sem_transcricao' END
    FROM academia.meetings m
    LEFT JOIN public.profiles p ON p.id = m.user_id
   WHERE m.status <> 'cancelled'
     AND (
       m.ata_status = 'draft'
       OR (
         -- Passou, não tem ata, e não há transcrição a caminho. `processing`
         -- fica de fora de propósito: ela ainda pode chegar, e oferecer ata
         -- manual aí faria a equipe escrever à mão o que a IA escreveria em
         -- minutos. Mesma régua do CORE.
         m.ata IS NULL
         AND m.session_date < (now() AT TIME ZONE 'America/Sao_Paulo')::date
         AND coalesce(m.transcript_status, 'not_available') NOT IN ('ready', 'processing')
       )
     )
   ORDER BY m.session_date ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_atas_para_revisar() TO authenticated, service_role;

COMMENT ON FUNCTION academia.staff_atas_para_revisar() IS
  'Fila de trabalho das atas: rascunhos a revisar E reuniões que passaram sem '
  'transcrição, que antes eram invisíveis para a equipe.';

-- ---------------------------------------------------------------------------
-- 3. Salvar sem publicar — e, com isso, a ata escrita à mão
--
-- Hoje o ÚNICO caminho de escrita a partir da tela é `aprovar_ata`: editar
-- obriga a publicar no mesmo clique. Quem quer corrigir metade do texto e
-- voltar amanhã não tem como, e quem clica errado publica.
--
-- A mesma função resolve a ata manual, e não é coincidência: escrever à mão é
-- salvar um rascunho numa reunião que ainda não tem ata. Uma segunda RPC de
-- "criar ata vazia" seria a mesma escrita com outro nome.
--
-- O CORE faz isso com INSERT direto pelo PostgREST, porque `core.artifacts` é
-- lida e escrita direto. Aqui não dá: desde a parte 2a a coluna `ata` está fora
-- do GRANT, justamente porque a linha é legitimamente do aluno. Tem que ser RPC.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.staff_salvar_ata(
  p_meeting_id uuid,
  p_ata        jsonb
) RETURNS void
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_status    text;
  v_matricula uuid;
  v_tinha_ata boolean;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode escrever a ata';
  END IF;

  IF p_ata IS NULL OR jsonb_typeof(p_ata) <> 'object' THEN
    RAISE EXCEPTION 'A ata precisa ser um objeto';
  END IF;

  SELECT ata_status, matricula_id, ata IS NOT NULL
    INTO v_status, v_matricula, v_tinha_ata
    FROM academia.meetings WHERE id = p_meeting_id;

  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Reunião não encontrada';
  END IF;

  -- Aprovada não se edita por baixo: o aluno já leu aquele texto. Reabrir é um
  -- ato explícito, e existe função para isso.
  IF v_status = 'approved' THEN
    RAISE EXCEPTION 'Esta ata já foi liberada. Reabra antes de editar.';
  END IF;

  UPDATE academia.meetings
     SET ata = p_ata,
         ata_status = 'draft',
         -- Só carimba na primeira escrita. Reescrever moveria a data para o dia
         -- da correção, e ela quer dizer "quando a ata passou a existir".
         ata_generated_at = coalesce(ata_generated_at, now()),
         updated_at = now()
   WHERE id = p_meeting_id;

  -- `ata_original` fica intocada de propósito: ela guarda o que a IA escreveu,
  -- e é o que permite ver depois o que a equipe mudou. Numa ata manual ela
  -- continua NULL, que é a resposta certa — não houve original.

  PERFORM academia.log_evento(
    v_matricula,
    CASE WHEN v_tinha_ata THEN 'ata_editada' ELSE 'ata_escrita_a_mao' END,
    'meetings', p_meeting_id, '{}'::jsonb
  );
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_salvar_ata(uuid, jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION academia.staff_salvar_ata(uuid, jsonb) IS
  'Grava a ata como RASCUNHO, sem publicar. Serve tanto para corrigir o texto '
  'da IA em duas sessões quanto para escrever a ata à mão quando a transcrição '
  'nunca chegou.';

-- ---------------------------------------------------------------------------
-- 4. Reabrir passa a devolver a ata para a fila
--
-- A função já existia e nunca teve botão. Faltava uma guarda: reabrir uma
-- reunião SEM ata a deixava em 'draft' com `ata` nulo — o estado que a tela do
-- staff renderiza como "a ata ainda não foi escrita", alcançável só por esse
-- caminho. Agora esse estado é legítimo (é a ata manual), mas continua errado
-- chegar nele por engano ao reabrir algo que nunca teve ata.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.reabrir_ata(p_meeting_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  v_matricula uuid;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas a equipe pode reabrir a ata';
  END IF;

  UPDATE academia.meetings
     SET ata_status = 'draft', ata_approved_at = NULL, ata_approved_by = NULL
   WHERE id = p_meeting_id
     AND ata IS NOT NULL
  RETURNING matricula_id INTO v_matricula;

  IF v_matricula IS NULL THEN
    RAISE EXCEPTION 'Não há ata para reabrir nesta reunião';
  END IF;

  PERFORM academia.log_evento(v_matricula, 'ata_reaberta', 'meetings', p_meeting_id, '{}'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION academia.reabrir_ata(uuid) TO authenticated, service_role;

-- Verificação desta migração, para quem for lê-la depois:
--   * a conversa do CS não sequestra mais a ata da devolutiva, e `minhas_atas`
--     devolve as duas com o `kind`;
--   * a reunião que passou sem transcrição APARECE na fila (antes, com
--     `ata_status` NULL, era invisível para a equipe);
--   * escrever à mão → rascunho → publicar → editar por baixo é recusado;
--   * roda duas vezes sem erro (DDL não idempotente já travou a fila de deploy
--     inteira da produção neste repositório).
