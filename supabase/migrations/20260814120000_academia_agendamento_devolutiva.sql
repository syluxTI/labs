-- Academia do Gestor — o aluno marca a devolutiva sozinho.
--
-- Contexto: o briefing põe a devolutiva como etapa 7 da jornada — reunião de 1
-- hora com o consultor especialista, ~3 dias depois do diagnóstico (RN01/RN02),
-- onde ele apresenta o plano de 6 meses. Até aqui não havia como marcar: nenhuma
-- tabela de reunião existia no schema `academia`.
--
-- POR QUE ISTO NÃO MEXE NO CORE
--
-- O bloqueio histórico deste bloco era físico, não técnico: uma pessoa tem UMA
-- agenda. Se a Academia e o CORE agendassem as mesmas consultoras sem enxergar
-- as reuniões um do outro, marcariam a mesma pessoa duas vezes no mesmo horário
-- — e nenhum dos dois lados teria como perceber. Era por isso que a saída certa
-- parecia ser mover `core.cs_pool` para `shared`.
--
-- A decisão de produto mudou a premissa: quem atende a Academia é um time
-- SEPARADO, que não atende o CORE. Sem recurso compartilhado não há choque, e o
-- CORE não precisa ser tocado. Mas premissa que sustenta um projeto inteiro não
-- pode viver só na cabeça de quem cadastra — por isso o trigger do item 1 abaixo
-- recusa, no banco, alguém que esteja nos dois pools.

-- ============================================================================
-- 1) O pool de quem atende a Academia
-- ============================================================================

CREATE TABLE IF NOT EXISTS academia.cs_pool (
  user_id  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active   boolean NOT NULL DEFAULT true,
  notes    text,
  added_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE academia.cs_pool IS
  'Consultores que recebem reuniões da Academia. Espelha core.cs_pool, mas os '
  'conjuntos são DISJUNTOS por decisão de produto — ver tg_academia_pool_exclusivo.';
COMMENT ON COLUMN academia.cs_pool.active IS
  'Pausa a entrada de NOVOS agendamentos sem tirar a pessoa do pool nem mexer '
  'nas reuniões já marcadas.';

ALTER TABLE academia.cs_pool ENABLE ROW LEVEL SECURITY;

CREATE POLICY "academia.cs_pool: staff full access" ON academia.cs_pool
  FOR ALL TO authenticated
  USING (academia.is_staff())
  WITH CHECK (academia.is_staff());

GRANT SELECT, INSERT, UPDATE, DELETE ON academia.cs_pool TO authenticated;

-- A guarda que o CORE não tem, porque lá não era necessária.
--
-- Cada produto só enxerga as próprias reuniões ao calcular disponibilidade:
-- `academia.compute_host_availability` conta `academia.meetings`, e a do CORE
-- conta `core.meetings` + `consulting_sessions`. Isso é seguro exatamente
-- enquanto os times forem disjuntos; no instante em que alguém estiver em dois
-- rosters, volta o choque entre produtos SEM NENHUM SINAL — a pessoa aparece
-- livre nos dois porque cada motor ignora o outro. Falhar no cadastro é barato;
-- descobrir por uma consultora com duas reuniões no mesmo horário, não.
--
-- São DOIS rosters do CORE, não um: `cs_pool` (entrevista do dono e de líderes)
-- e `diagnostico_pool` (apresentação do Diagnóstico), separados de propósito lá.
-- Checar só o primeiro deixaria a porta aberta pelo segundo.
CREATE OR REPLACE FUNCTION academia.tg_pool_exclusivo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'core', 'public', 'pg_temp'
AS $$
DECLARE
  v_onde text;
BEGIN
  SELECT CASE
           WHEN EXISTS (SELECT 1 FROM core.cs_pool WHERE user_id = NEW.user_id)
             THEN 'entrevistas do CORE'
           WHEN EXISTS (SELECT 1 FROM core.diagnostico_pool WHERE user_id = NEW.user_id)
             THEN 'apresentação do Diagnóstico do CORE'
         END
    INTO v_onde;

  IF v_onde IS NOT NULL THEN
    RAISE EXCEPTION
      'Esta pessoa já atende %. Os rosters são separados: cada produto só '
      'enxerga as próprias reuniões, então estar nos dois causaria agendamento '
      'duplo sem aviso.', v_onde
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER tg_academia_pool_exclusivo
  BEFORE INSERT OR UPDATE OF user_id ON academia.cs_pool
  FOR EACH ROW EXECUTE FUNCTION academia.tg_pool_exclusivo();

-- ============================================================================
-- 2) As reuniões
-- ============================================================================

CREATE TABLE IF NOT EXISTS academia.meetings (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matricula_id             uuid NOT NULL REFERENCES academia.matriculas(id) ON DELETE CASCADE,
  user_id                  uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  company_id               uuid NOT NULL,
  -- Só devolutiva por ora. Conclusão e reuniões avulsas com o CS entram depois,
  -- e é aqui que o CHECK cresce.
  kind                     text NOT NULL DEFAULT 'devolutiva'
                             CHECK (kind IN ('devolutiva')),
  title                    text NOT NULL,
  consultant_user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  session_date             date NOT NULL,
  start_time               time without time zone NOT NULL,
  end_time                 time without time zone NOT NULL,
  status                   text NOT NULL DEFAULT 'scheduled'
                             CHECK (status IN ('scheduled','confirmed','completed','cancelled','no_show')),
  meeting_url              text,
  meeting_code             text,
  google_calendar_event_id text,
  notes                    text,
  scheduled_by             uuid NOT NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academia_meetings_host_date
  ON academia.meetings (consultant_user_id, session_date);
CREATE INDEX IF NOT EXISTS idx_academia_meetings_matricula
  ON academia.meetings (matricula_id);

-- Anti double-booking. Sem isto, dois alunos clicando no mesmo horário no mesmo
-- segundo marcam os dois: a checagem de disponibilidade acontece ANTES do insert,
-- e entre uma coisa e outra cabe a corrida. Aqui o segundo insert vira 23505, que
-- a edge function traduz em "esse horário acabou de ser tomado".
CREATE UNIQUE INDEX IF NOT EXISTS academia_meetings_host_slot_active_uniq
  ON academia.meetings (consultant_user_id, session_date, start_time)
  WHERE status IN ('scheduled', 'confirmed');

-- Uma devolutiva ativa por matrícula.
CREATE UNIQUE INDEX IF NOT EXISTS academia_meetings_devolutiva_ativa_uniq
  ON academia.meetings (matricula_id, kind)
  WHERE status IN ('scheduled', 'confirmed');

ALTER TABLE academia.meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "academia.meetings: staff full access" ON academia.meetings
  FOR ALL TO authenticated
  USING (academia.is_staff())
  WITH CHECK (academia.is_staff());

-- O aluno LÊ a própria reunião. Escrita é só pela RPC/edge function, que valida
-- slot, prazo e disponibilidade — insert direto pelo cliente pularia tudo isso.
CREATE POLICY "academia.meetings: aluno lê a própria" ON academia.meetings
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT ON academia.meetings TO authenticated;

-- Backstop de banco contra bloqueio manual de agenda, espelhando o
-- tg_enforce_meeting_not_blocked do CORE (20260721120000).
--
-- A disponibilidade já filtra bloqueios, mas ela é uma FOTO: entre ver o slot e
-- confirmar, o consultor pode ter bloqueado a agenda. Só o banco pode dizer não
-- no instante do insert.
--
-- Lê shared.consultant_blocked_times SEM filtrar por `product`, de propósito e
-- seguindo a regra fixada em 20260707150000: agenda é da PESSOA, não do produto.
-- Quem bloqueou a quinta de manhã bloqueou para todo mundo.
CREATE OR REPLACE FUNCTION academia.tg_meeting_nao_bloqueada()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.status NOT IN ('scheduled', 'confirmed') THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM shared.consultant_blocked_times b
     WHERE b.consultant_id = NEW.consultant_user_id
       AND b.block_date = NEW.session_date
       AND NOT (NEW.start_time >= b.end_time OR NEW.end_time <= b.start_time)
  ) THEN
    RAISE EXCEPTION 'slot_blocked' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER tg_academia_meeting_nao_bloqueada
  BEFORE INSERT OR UPDATE ON academia.meetings
  FOR EACH ROW EXECUTE FUNCTION academia.tg_meeting_nao_bloqueada();

-- ============================================================================
-- 3) Disponibilidade
-- ============================================================================

-- Cópia deliberada de core.compute_host_availability (20260707150000:72-157),
-- com core.meetings trocada por academia.meetings.
--
-- DÍVIDA ASSUMIDA, e o motivo: generalizar a função do CORE mexeria no
-- agendamento de um produto que já roda com clientes reais. A duplicação é o
-- preço de não arriscar isso agora.
--
-- QUANDO FUNDIR: no dia em que uma mesma pessoa atender os dois produtos. Aí
-- esta função e a do CORE viram uma só, que soma as reuniões dos dois lados, e
-- o pool volta a ser candidato a morar em `shared`. O trigger
-- tg_academia_pool_exclusivo é o alarme que dispara nesse dia.
--
-- Regras mantidas iguais às do CORE porque são da casa, não do produto: sem fim
-- de semana, teto de 3 reuniões/dia, grade fixa de 5 slots de 1h, buffer de 30
-- min entre reuniões, bloqueio manual sem buffer.
CREATE OR REPLACE FUNCTION academia.compute_host_availability(
  host_uuid uuid, from_date date, until_date date
)
 RETURNS TABLE(available_date date, start_time time without time zone, end_time time without time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  slot record;
  d date;
  per_day_count int;
BEGIN
  FOR d IN SELECT generate_series(from_date, until_date, interval '1 day')::date
  LOOP
    IF extract(isodow FROM d) IN (6, 7) THEN
      CONTINUE;
    END IF;

    SELECT count(*) INTO per_day_count
      FROM academia.meetings m
     WHERE m.consultant_user_id = host_uuid
       AND m.session_date = d
       AND m.status IN ('scheduled', 'confirmed');

    IF per_day_count >= 3 THEN
      CONTINUE;
    END IF;

    FOR slot IN
      SELECT * FROM (VALUES
        ('09:30'::time, '10:30'::time),
        ('11:00'::time, '12:00'::time),
        ('14:30'::time, '15:30'::time),
        ('16:00'::time, '17:00'::time),
        ('17:30'::time, '18:30'::time)
      ) AS s(st, et)
    LOOP
      IF EXISTS (
        SELECT 1 FROM academia.meetings m
         WHERE m.consultant_user_id = host_uuid
           AND m.session_date = d
           AND m.status IN ('scheduled', 'confirmed')
           AND NOT (
             slot.st >= m.end_time + INTERVAL '30 minutes'
             OR slot.et + INTERVAL '30 minutes' <= m.start_time
           )
      ) THEN
        CONTINUE;
      END IF;

      IF EXISTS (
        SELECT 1 FROM shared.consultant_blocked_times b
         WHERE b.consultant_id = host_uuid
           AND b.block_date = d
           AND NOT (slot.st >= b.end_time OR slot.et <= b.start_time)
      ) THEN
        CONTINUE;
      END IF;

      available_date := d;
      start_time := slot.st;
      end_time := slot.et;
      RETURN NEXT;
    END LOOP;
  END LOOP;
END;
$$;

-- Fan-out sobre o pool. Devolve uma linha por (data, slot, host) sem deduplicar
-- — quem chama deduplica, como no CORE.
--
-- As três condições de elegibilidade são as mesmas do CORE, e a terceira é a que
-- mais importa: `google_calendar_connected`. É a lição do BRL-337 — conta sem
-- Calendar nunca aparece ocupada e nunca acumula carga, então parece sempre
-- livre com zero reuniões e VENCE o desempate de menos-carregado em todo slot.
-- Um buraco negro de agendamento.
CREATE OR REPLACE FUNCTION academia.compute_pool_availability(
  from_date date, until_date date
)
 RETURNS TABLE(available_date date, start_time time without time zone,
               end_time time without time zone, host_uuid uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE
  cs_user RECORD;
BEGIN
  FOR cs_user IN
    SELECT cp.user_id
      FROM academia.cs_pool cp
      JOIN public.profiles p ON p.id = cp.user_id
      JOIN public.staff_profiles sp ON sp.id = cp.user_id
     WHERE cp.active = true
       AND sp.google_calendar_connected = true
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, cs_user.user_id
        FROM academia.compute_host_availability(cs_user.user_id, from_date, until_date) a;
  END LOOP;
END;
$$;

-- ============================================================================
-- 4) Quando o aluno pode marcar
-- ============================================================================

-- RN01: 3 dias entre o diagnóstico e a devolutiva. A data mínima sai daqui, e
-- não do relógio do browser, porque o cliente é parte hostil: quem mexer no
-- relógio da própria máquina não deve conseguir horário mais cedo.
--
-- Devolve NULL quando o aluno não concluiu o diagnóstico — que é o mesmo que
-- dizer "ainda não pode marcar".
CREATE OR REPLACE FUNCTION academia.data_minima_devolutiva()
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT (s.completed_at AT TIME ZONE 'America/Sao_Paulo')::date + 3
    FROM academia.diagnostico_sessoes s
   WHERE s.matricula_id = academia.my_matricula_id()
     AND s.status = 'concluido'
   ORDER BY s.completed_at DESC
   LIMIT 1;
$$;

-- A reunião do aluno logado, para a tela saber o que mostrar.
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
     AND m.status IN ('scheduled', 'confirmed')
   ORDER BY m.session_date, m.start_time
   LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION academia.data_minima_devolutiva() TO authenticated;
GRANT EXECUTE ON FUNCTION academia.minha_devolutiva() TO authenticated;
GRANT EXECUTE ON FUNCTION academia.compute_host_availability(uuid, date, date) TO service_role;
GRANT EXECUTE ON FUNCTION academia.compute_pool_availability(date, date) TO service_role;

-- Gatilho de updated_at, no mesmo padrão das outras tabelas do schema.
CREATE TRIGGER tg_academia_meetings_updated_at
  BEFORE UPDATE ON academia.meetings
  FOR EACH ROW EXECUTE FUNCTION academia.touch_updated_at();
