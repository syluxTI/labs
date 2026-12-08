-- A agenda é da PESSOA, não do produto.
--
-- Vanguard, CORE e Academia calculam disponibilidade cada um com a própria
-- função, e cada uma enxergava só um pedaço:
--
--   core.compute_host_availability      → consulting_sessions + core.meetings
--   academia.compute_host_availability  → academia.meetings
--
-- Ou seja: as duas eram CEGAS uma para a outra. Alguém nos dois rosters aparece
-- livre nos dois motores no mesmo horário e leva reunião dobrada — e os índices
-- únicos de anti-double-booking não pegam isso, porque são POR TABELA
-- (`core_meetings_host_slot_active_uniq`, `academia_meetings_host_slot_active_uniq`).
-- Quem protege é o cálculo de disponibilidade, e é aqui que a correção mora.
--
-- Era essa cegueira que o trigger `tg_academia_pool_exclusivo` cobria, recusando
-- cadastrar na Academia quem já estava nos pools do CORE. A própria migração que
-- o criou dizia que era arranjo temporário: "seguro exatamente enquanto os times
-- forem disjuntos; no instante em que alguém estiver em dois rosters, volta o
-- choque entre produtos SEM NENHUM SINAL". Esse dia chegou — a mesma professora
-- passa a atender Academia e CORE. Com a cegueira resolvida, o trigger vira
-- exatamente o que atrapalha, e sai junto (nunca antes).
--
-- POR QUE A CONTA VAI PARA `shared` E NÃO DUPLICADA NAS DUAS FUNÇÕES: elas já
-- eram cópia uma da outra e divergiram justamente aqui. Duplicar de novo é
-- garantir que o próximo produto reabra o buraco. Com um lugar só, incluir um
-- quarto produto é uma linha.
--
-- DIREÇÃO DO RISCO, para quem revisa: esta mudança só TIRA horário da oferta,
-- nunca acrescenta. Ela não consegue criar reunião dobrada; no pior caso oferece
-- menos. É o que a torna segura de subir num produto com clientes reais.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) A conta, num lugar só
-- ─────────────────────────────────────────────────────────────────────────────

-- Quantas reuniões a pessoa já tem naquele dia, somando os três produtos.
-- Alimenta o teto de 3 por dia, que é da PESSOA e não de cada produto: três de
-- cada dariam nove num dia.
CREATE OR REPLACE FUNCTION shared.reunioes_da_pessoa_no_dia(p_host uuid, p_dia date)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'core', 'academia', 'public', 'pg_temp'
AS $$
  SELECT (SELECT count(*) FROM public.consulting_sessions s
           WHERE s.consultant_id = p_host
             AND s.session_date = p_dia
             AND s.status IN ('scheduled', 'confirmed'))
       + (SELECT count(*) FROM core.meetings m
           WHERE m.consultant_user_id = p_host
             AND m.session_date = p_dia
             AND m.status IN ('scheduled', 'confirmed'))
       + (SELECT count(*) FROM academia.meetings a
           WHERE a.consultant_user_id = p_host
             AND a.session_date = p_dia
             AND a.status IN ('scheduled', 'confirmed'));
$$;

COMMENT ON FUNCTION shared.reunioes_da_pessoa_no_dia(uuid, date) IS
  'Reuniões da pessoa no dia, somando Vanguard, CORE e Academia. O teto diário é '
  'da pessoa: contado por produto, três de cada viram nove num dia.';

-- O horário conflita com alguma reunião da pessoa, em qualquer produto?
--
-- O buffer de 30 minutos dos dois lados é o mesmo que o CORE já aplicava, e é
-- deslocamento, não sobreposição: reunião que TERMINA às 14h ainda bloqueia um
-- slot que começa 14h15.
CREATE OR REPLACE FUNCTION shared.horario_ocupado_da_pessoa(
  p_host uuid, p_dia date, p_inicio time, p_fim time
)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'core', 'academia', 'public', 'pg_temp'
AS $$
  SELECT EXISTS (
           SELECT 1 FROM public.consulting_sessions s
            WHERE s.consultant_id = p_host
              AND s.session_date = p_dia
              AND s.status IN ('scheduled', 'confirmed')
              AND NOT (p_inicio >= s.end_time + INTERVAL '30 minutes'
                    OR p_fim + INTERVAL '30 minutes' <= s.start_time))
      OR EXISTS (
           SELECT 1 FROM core.meetings m
            WHERE m.consultant_user_id = p_host
              AND m.session_date = p_dia
              AND m.status IN ('scheduled', 'confirmed')
              AND NOT (p_inicio >= m.end_time + INTERVAL '30 minutes'
                    OR p_fim + INTERVAL '30 minutes' <= m.start_time))
      OR EXISTS (
           SELECT 1 FROM academia.meetings a
            WHERE a.consultant_user_id = p_host
              AND a.session_date = p_dia
              AND a.status IN ('scheduled', 'confirmed')
              AND NOT (p_inicio >= a.end_time + INTERVAL '30 minutes'
                    OR p_fim + INTERVAL '30 minutes' <= a.start_time));
$$;

COMMENT ON FUNCTION shared.horario_ocupado_da_pessoa(uuid, date, time, time) IS
  'Conflito do horário com qualquer reunião da pessoa, em qualquer produto, com '
  'buffer de 30 min dos dois lados.';

GRANT EXECUTE ON FUNCTION shared.reunioes_da_pessoa_no_dia(uuid, date) TO service_role;
GRANT EXECUTE ON FUNCTION shared.horario_ocupado_da_pessoa(uuid, date, time, time) TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) As duas funções passam a usar a conta única
-- ─────────────────────────────────────────────────────────────────────────────
--
-- O corpo é o mesmo de antes em tudo o mais: fim de semana fora, os cinco slots
-- fixos, e o bloqueio manual (`shared.consultant_blocked_times`) SEM buffer —
-- bloqueio é a pessoa dizendo "não me marque", não uma reunião que precisa de
-- deslocamento.

CREATE OR REPLACE FUNCTION core.compute_host_availability(
  host_uuid uuid, from_date date, until_date date
)
 RETURNS TABLE(available_date date, start_time time without time zone, end_time time without time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'core', 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  slot record;
  d date;
BEGIN
  FOR d IN SELECT generate_series(from_date, until_date, interval '1 day')::date
  LOOP
    IF extract(isodow FROM d) IN (6, 7) THEN CONTINUE; END IF;
    IF shared.reunioes_da_pessoa_no_dia(host_uuid, d) >= 3 THEN CONTINUE; END IF;

    FOR slot IN
      SELECT * FROM (VALUES
        ('09:30'::time, '10:30'::time),
        ('11:00'::time, '12:00'::time),
        ('14:30'::time, '15:30'::time),
        ('16:00'::time, '17:00'::time),
        ('17:30'::time, '18:30'::time)
      ) AS s(st, et)
    LOOP
      IF shared.horario_ocupado_da_pessoa(host_uuid, d, slot.st, slot.et) THEN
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
BEGIN
  FOR d IN SELECT generate_series(from_date, until_date, interval '1 day')::date
  LOOP
    IF extract(isodow FROM d) IN (6, 7) THEN CONTINUE; END IF;
    IF shared.reunioes_da_pessoa_no_dia(host_uuid, d) >= 3 THEN CONTINUE; END IF;

    FOR slot IN
      SELECT * FROM (VALUES
        ('09:30'::time, '10:30'::time),
        ('11:00'::time, '12:00'::time),
        ('14:30'::time, '15:30'::time),
        ('16:00'::time, '17:00'::time),
        ('17:30'::time, '18:30'::time)
      ) AS s(st, et)
    LOOP
      IF shared.horario_ocupado_da_pessoa(host_uuid, d, slot.st, slot.et) THEN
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

GRANT EXECUTE ON FUNCTION core.compute_host_availability(uuid, date, date) TO service_role;
GRANT EXECUTE ON FUNCTION academia.compute_host_availability(uuid, date, date) TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) A muleta sai — e só agora
-- ─────────────────────────────────────────────────────────────────────────────

DROP TRIGGER IF EXISTS tg_academia_pool_exclusivo ON academia.cs_pool;
DROP FUNCTION IF EXISTS academia.tg_pool_exclusivo();

COMMENT ON TABLE academia.cs_pool IS
  'Professores que atendem as reuniões da Academia. A mesma pessoa PODE estar '
  'nos rosters do CORE: desde 20260828 a disponibilidade é calculada sobre a '
  'agenda da pessoa nos três produtos (shared.horario_ocupado_da_pessoa), então '
  'reunião num produto bloqueia o horário nos outros.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 4) Quem é elegível, num lugar só
-- ─────────────────────────────────────────────────────────────────────────────
--
-- A regra estava embutida dentro de `compute_pool_availability`. O rodízio
-- precisa dela também — para saber de quem é a vez ANTES de olhar agenda — e
-- reescrevê-la em TypeScript seria repetir o erro que esta migração conserta:
-- a mesma regra em dois lugares, divergindo em silêncio.
--
-- `google_calendar_connected` continua obrigatório. É o BRL-337: conta sem
-- Calendar nunca aparece ocupada, nunca acumula carga, vence todo desempate e
-- captura as reuniões — a pessoa real nem fica sabendo.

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
     AND sp.google_calendar_connected = true
   ORDER BY cp.added_at, cp.user_id;
$$;

COMMENT ON FUNCTION academia.professores_elegiveis() IS
  'Professores que podem receber reunião da Academia. Ordem estável por '
  'added_at — é o desempate do rodízio entre quem nunca recebeu.';

GRANT EXECUTE ON FUNCTION academia.professores_elegiveis() TO service_role;

-- E a disponibilidade do pool passa a beber da mesma fonte.
CREATE OR REPLACE FUNCTION academia.compute_pool_availability(from_date date, until_date date)
 RETURNS TABLE(available_date date, start_time time without time zone,
               end_time time without time zone, host_uuid uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
DECLARE prof RECORD;
BEGIN
  FOR prof IN SELECT e.user_id FROM academia.professores_elegiveis() e
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, prof.user_id
        FROM academia.compute_host_availability(prof.user_id, from_date, until_date) a;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION academia.compute_pool_availability(date, date) TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5) A fila do rodízio — no SQL, porque tem dois leitores
-- ─────────────────────────────────────────────────────────────────────────────
--
-- A distribuição deixa de ser por CARGA e passa a ser RODÍZIO. A regra anterior
-- ("menos carregado primeiro") se inverte na prática: quem tem mais reuniões
-- futuras perde toda comparação e para de receber — foi o que o CORE mediu antes
-- de trocar.
--
-- POR QUE AQUI E NÃO NO TYPESCRIPT: são dois leitores — a função de
-- agendamento e o painel do admin, que precisa mostrar de quem é a próxima vez
-- para a equipe conferir se está girando. Em TypeScript, o painel precisaria de
-- uma segunda cópia da regra. Duas cópias da mesma regra divergindo em silêncio
-- é exatamente o defeito que esta migração conserta lá em cima; repeti-lo aqui
-- seria piada.
--
-- A fila é DERIVADA das próprias reuniões, sem ponteiro guardado: ponteiro
-- dessincroniza quando alguém entra ou sai do pool, ou quando uma reunião é
-- cancelada. Isto se corrige sozinho.
--
-- `created_at` e não `session_date`: a vez é consumida quando a reunião é
-- MARCADA. Pela data da sessão, quem marcou para daqui a um mês pareceria estar
-- há mais tempo sem receber e receberia de novo na hora.
--
-- `NULLS FIRST`: quem nunca recebeu entra na frente — professor novo estreia na
-- próxima reunião, não depois de uma volta inteira. Empate entre dois assim é
-- resolvido pela ordem de entrada no pool.

CREATE OR REPLACE FUNCTION academia.professor_da_vez()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'academia', 'public', 'pg_temp'
AS $$
  SELECT e.user_id
    FROM academia.professores_elegiveis() e
    JOIN academia.cs_pool cp ON cp.user_id = e.user_id
    LEFT JOIN LATERAL (
      SELECT max(m.created_at) AS ultima
        FROM academia.meetings m
       WHERE m.consultant_user_id = e.user_id
         -- Cancelada não conta: quem teve a reunião desmarcada não gastou a vez.
         AND m.status <> 'cancelled'
         -- SÓ O QUE O POOL DISTRIBUI consome a vez. Reunião atribuída à mão
         -- pela equipe não é vez de ninguém — contá-la mandaria a pessoa para o
         -- fim da fila por trabalho que a fila não deu a ela. Mesmo raciocínio
         -- do `ROTATION_KINDS` do CORE. Quando a parte 2 trouxer reuniões
         -- avulsas de CS, elas entram aqui só se passarem a ser distribuídas.
         AND m.kind = 'devolutiva'
    ) u ON true
   ORDER BY u.ultima ASC NULLS FIRST, cp.added_at, e.user_id
   LIMIT 1;
$$;

COMMENT ON FUNCTION academia.professor_da_vez() IS
  'De quem é a próxima reunião da Academia. Rodízio derivado do created_at das '
  'próprias reuniões, sem ponteiro guardado. Cancelada não conta; quem nunca '
  'recebeu entra na frente.';

-- `authenticated` porque o painel do admin também lê. A função não expõe nada
-- além do uuid de quem já é público no painel de pool.
GRANT EXECUTE ON FUNCTION academia.professor_da_vez() TO authenticated, service_role;
