-- Academia — a reunião avulsa do CS, e o papel de quem está no pool.
--
-- Parte 2b. O CS passa a marcar reunião com um aluno escolhido por ele, fora da
-- devolutiva, podendo convidar o professor.
--
-- O PRIMEIRO ITEM É UM CONSERTO, e sem ele nada disto funciona.

-- ---------------------------------------------------------------------------
-- 1. O índice que impediria a segunda reunião com o mesmo aluno
--
-- `academia_meetings_devolutiva_ativa_uniq` está em (matricula_id, kind) e,
-- apesar do nome, vale para TODO kind. Isso é correto para devolutiva e
-- conclusão — cada aluno tem uma de cada — e passa despercebido justamente
-- porque hoje só existem esses dois tipos.
--
-- Com reunião avulsa entrando, ele viraria um teto de UMA reunião de CS por
-- aluno para sempre: a segunda voltaria 23505, que a interface traduziria como
-- "esse horário acabou de ser tomado" — a mensagem errada para o problema
-- errado, e ninguém acharia a causa.
--
-- O índice passa a valer só para os tipos que são de fato únicos.
-- ---------------------------------------------------------------------------

DROP INDEX IF EXISTS academia.academia_meetings_devolutiva_ativa_uniq;

CREATE UNIQUE INDEX IF NOT EXISTS academia_meetings_devolutiva_ativa_uniq
  ON academia.meetings (matricula_id, kind)
  WHERE status IN ('scheduled', 'confirmed')
    AND kind IN ('devolutiva', 'conclusao');

COMMENT ON INDEX academia.academia_meetings_devolutiva_ativa_uniq IS
  'Uma devolutiva e uma conclusão ativas por matrícula. NÃO alcança as reuniões '
  'avulsas do CS de propósito: dessas o aluno pode ter quantas precisar.';

-- ---------------------------------------------------------------------------
-- 2. O tipo novo
-- ---------------------------------------------------------------------------

ALTER TABLE academia.meetings DROP CONSTRAINT IF EXISTS meetings_kind_check;
ALTER TABLE academia.meetings DROP CONSTRAINT IF EXISTS academia_meetings_kind_check;

ALTER TABLE academia.meetings
  ADD CONSTRAINT academia_meetings_kind_check
  CHECK (kind IN ('devolutiva', 'conclusao', 'cs'));

-- ---------------------------------------------------------------------------
-- 3. O professor convidado
--
-- Coluna e não tabela de participantes: o convite é UMA pessoa a mais, e uma
-- tabela para isso exigiria join em todo lugar que hoje lê a reunião direto.
-- Se um dia precisar de vários convidados, é aqui que vira tabela.
--
-- Quem é convidado NÃO fica ocupado nas nossas tabelas — a reunião é do CS. Ele
-- fica ocupado pelo Google Calendar, porque recebe o evento e a disponibilidade
-- da Academia lê a agenda pessoal de cada um (`fetchGCalBusyMap`). É o caminho
-- certo: convidado que recusa o convite volta a ficar livre sozinho, coisa que
-- uma marcação nossa não saberia desfazer.
-- ---------------------------------------------------------------------------

ALTER TABLE academia.meetings
  ADD COLUMN IF NOT EXISTS guest_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN academia.meetings.guest_user_id IS
  'Convidado a mais no evento do Google (o professor, quando o CS o chama). Não '
  'é o anfitrião e não ocupa agenda nas nossas tabelas — ocupa pelo Calendar.';

DO $$
BEGIN
  ALTER TABLE academia.meetings
    ADD CONSTRAINT academia_meetings_guest_check
    CHECK (guest_user_id IS NULL OR guest_user_id <> consultant_user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- E o aluno passa a poder ver o campo (a leitura dele é por coluna desde 2a).
GRANT SELECT (guest_user_id) ON academia.meetings TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. O papel de quem está no pool
--
-- `academia.cs_pool` guarda hoje quem dá devolutiva — apesar do nome, são
-- professores. Com o CS entrando, a mesma tabela passa a guardar os dois, e o
-- papel diz quem é quem.
--
-- Coluna e não tabela nova porque a regra de elegibilidade é a mesma para os
-- dois (staff + Google Calendar conectado), e duplicar a tabela duplicaria essa
-- regra. Fica registrado que o destino desta tabela é `shared` — a Academia não
-- pode ter FK para `core.cs_pool`, e o pool do CS é o mesmo do CORE.
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  ALTER TABLE academia.cs_pool ADD COLUMN papel text NOT NULL DEFAULT 'professor';
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE academia.cs_pool
    ADD CONSTRAINT academia_cs_pool_papel_check CHECK (papel IN ('professor', 'cs'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMENT ON COLUMN academia.cs_pool.papel IS
  'professor = recebe devolutiva pelo rodízio. cs = atende o aluno e marca '
  'reunião avulsa. A mesma pessoa pode ter as duas linhas se fizer as duas coisas.';

-- A chave primária era só user_id; com dois papéis possíveis para a mesma
-- pessoa, ela passa a ser o par.
DO $$
BEGIN
  ALTER TABLE academia.cs_pool DROP CONSTRAINT IF EXISTS cs_pool_pkey;
  ALTER TABLE academia.cs_pool ADD PRIMARY KEY (user_id, papel);
EXCEPTION WHEN invalid_table_definition THEN NULL;
END $$;

-- O rodízio da devolutiva passa a olhar só quem é professor. Sem isto, cadastrar
-- a Nayara como CS a colocaria na fila de dar devolutiva.
CREATE OR REPLACE FUNCTION academia.professores_elegiveis()
 RETURNS TABLE(user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT cp.user_id
    FROM academia.cs_pool cp
    JOIN public.profiles p        ON p.id = cp.user_id
    JOIN public.staff_profiles sp ON sp.id = cp.user_id
   WHERE cp.active = true
     AND cp.papel = 'professor'
     AND sp.google_calendar_connected = true
   ORDER BY cp.added_at, cp.user_id;
$$;

GRANT EXECUTE ON FUNCTION academia.professores_elegiveis() TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Marcar a reunião avulsa
--
-- RPC e não insert direto: a checagem de choque e a resolução da matrícula
-- precisam acontecer do lado do servidor. Pelo PostgREST o cliente montaria a
-- linha inteira — inclusive `consultant_user_id` e `matricula_id` — e um
-- engano ali marca reunião na agenda de outra pessoa, ou na matrícula errada.
--
-- Devolve o id porque quem chama precisa dele para pedir o evento do Google.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION academia.staff_criar_reuniao(
  p_matricula_id uuid,
  p_titulo       text,
  p_dia          date,
  p_inicio       time,
  p_fim          time,
  p_convidado    uuid DEFAULT NULL
) RETURNS uuid
 LANGUAGE plpgsql
 VOLATILE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
DECLARE
  v_host      uuid := auth.uid();
  v_user_id   uuid;
  v_company   uuid;
  v_id        uuid;
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode marcar reunião';
  END IF;

  IF p_fim <= p_inicio THEN
    RAISE EXCEPTION 'O fim tem que ser depois do início';
  END IF;

  -- O anfitrião é sempre quem está marcando. O CS conduz a reunião dele; para
  -- marcar NA agenda de outra pessoa existe a devolutiva, que passa pelo
  -- rodízio. Deixar o host livre aqui seria abrir caminho para encher a agenda
  -- alheia sem que a pessoa soubesse.
  IF v_host IS NULL THEN
    RAISE EXCEPTION 'Sem usuário autenticado';
  END IF;

  SELECT m.user_id, m.company_id INTO v_user_id, v_company
    FROM academia.matriculas m WHERE m.id = p_matricula_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Matrícula não encontrada';
  END IF;

  IF p_convidado = v_host THEN
    RAISE EXCEPTION 'O convidado não pode ser quem está marcando';
  END IF;

  -- Choque na agenda de quem CONDUZ, somando os três produtos. O convidado não
  -- entra nesta conta: ele é convidado, e pode recusar.
  IF shared.horario_ocupado_da_pessoa(v_host, p_dia, p_inicio, p_fim) THEN
    RAISE EXCEPTION 'Você já tem compromisso nesse horário';
  END IF;

  INSERT INTO academia.meetings (
    matricula_id, user_id, company_id, kind, title,
    consultant_user_id, guest_user_id,
    session_date, start_time, end_time, status, scheduled_by
  ) VALUES (
    p_matricula_id, v_user_id, v_company, 'cs',
    coalesce(nullif(btrim(p_titulo), ''), 'Conversa com a Academia'),
    v_host, p_convidado,
    p_dia, p_inicio, p_fim, 'scheduled', v_host
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_criar_reuniao(uuid, text, date, time, time, uuid)
  TO authenticated, service_role;

COMMENT ON FUNCTION academia.staff_criar_reuniao(uuid, text, date, time, time, uuid) IS
  'Reunião avulsa do CS com um aluno. O anfitrião é sempre quem chama; o '
  'convidado (o professor) entra só como participante do evento do Google.';

-- ---------------------------------------------------------------------------
-- 6. A agenda passa a mostrar o convidado
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS academia.staff_agenda(date, date);

CREATE FUNCTION academia.staff_agenda(p_de date, p_ate date)
 RETURNS TABLE (
   id                   uuid,
   matricula_id         uuid,
   kind                 text,
   title                text,
   session_date         date,
   start_time           time without time zone,
   end_time             time without time zone,
   status               text,
   meeting_url          text,
   was_rescheduled      boolean,
   attendance_answer    text,
   ata_status           text,
   transcript_status    text,
   aluno_user_id        uuid,
   aluno_nome           text,
   aluno_email          text,
   empresa              text,
   professor_user_id    uuid,
   professor_nome       text,
   professor_email      text,
   convidado_user_id    uuid,
   convidado_nome       text
 )
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'shared', 'pg_temp'
AS $$
BEGIN
  IF NOT academia.is_staff() THEN
    RAISE EXCEPTION 'Apenas staff pode ver a agenda da Academia';
  END IF;

  RETURN QUERY
  SELECT m.id, m.matricula_id, m.kind, m.title, m.session_date, m.start_time,
         m.end_time, m.status, m.meeting_url, m.was_rescheduled,
         m.attendance_answer, m.ata_status, m.transcript_status,
         m.user_id, aluno.full_name, aluno.email, c.name,
         m.consultant_user_id, prof.full_name, prof.email,
         m.guest_user_id, conv.full_name
    FROM academia.meetings m
    LEFT JOIN shared.profiles aluno ON aluno.id = m.user_id
    LEFT JOIN shared.profiles prof  ON prof.id  = m.consultant_user_id
    LEFT JOIN shared.profiles conv  ON conv.id  = m.guest_user_id
    LEFT JOIN shared.companies c    ON c.id     = m.company_id
   WHERE m.session_date BETWEEN p_de AND p_ate
   ORDER BY m.session_date, m.start_time;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.staff_agenda(date, date) TO authenticated, service_role;

COMMENT ON FUNCTION academia.staff_agenda(date, date) IS
  'Agenda da equipe por intervalo. Traz canceladas de propósito — a tela mostra '
  'o histórico do dia, e uma reunião que sumiu sem rastro é pior do que uma riscada.';
