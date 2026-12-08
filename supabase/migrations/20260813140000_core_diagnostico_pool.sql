-- Lista do DIAGNÓSTICO: quem apresenta o Diagnóstico Estrutural ao cliente.
--
-- Roster separado do `core.cs_pool` de propósito. São dois times com dois
-- papéis:
--   * core.cs_pool          → entrevista do dono e entrevistas de líderes,
--                             conduzidas pelo CS;
--   * core.diagnostico_pool → apresentação do Diagnóstico (devolutiva),
--                             conduzida pelas consultoras responsáveis por ele.
--
-- Estar num não implica estar no outro: quem faz entrevista não
-- necessariamente apresenta Diagnóstico, e vice-versa. Um flag dentro do
-- cs_pool obrigaria as consultoras do Diagnóstico a entrar no pool de
-- entrevistas só para poderem apresentar — e aí elas passariam a receber
-- entrevista do dono por distribuição de carga, que não é o trabalho delas.
--
-- Mesma forma do core.cs_pool (user_id PK, active, notes, added_at) para o
-- encanamento de disponibilidade ser idêntico.

CREATE TABLE IF NOT EXISTS core.diagnostico_pool (
  user_id  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active   boolean NOT NULL DEFAULT true,
  notes    text,
  added_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE core.diagnostico_pool IS
  'Consultoras que apresentam o Diagnóstico Estrutural (reunião kind=devolutiva). Roster próprio, separado de core.cs_pool, que atende entrevista do dono e de líderes. A carga é distribuída entre as ativas.';

ALTER TABLE core.diagnostico_pool ENABLE ROW LEVEL SECURITY;

-- Mesma policy do core.cs_pool: só staff lê/escreve. O cliente nunca consulta
-- esta tabela — ele recebe horários já resolvidos pela edge function.
DROP POLICY IF EXISTS "core.diagnostico_pool: staff full access" ON core.diagnostico_pool;
CREATE POLICY "core.diagnostico_pool: staff full access"
  ON core.diagnostico_pool
  FOR ALL
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));

-- Disponibilidade agregada da lista do Diagnóstico.
--
-- Gêmea de core.compute_cs_pool_availability, sobre o outro roster. As três
-- exigências são as mesmas de propósito: pool ativo + is_active_core (o
-- switch "não disponível para reuniões" do admin) + Google Calendar conectado.
-- Sem a agenda conectada não há como cruzar ocupação, e oferecer horário
-- nesse estado gera reunião em cima de compromisso existente.
CREATE OR REPLACE FUNCTION core.compute_diagnostico_pool_availability(
  from_date date,
  until_date date
)
RETURNS TABLE(
  available_date date,
  start_time time without time zone,
  end_time time without time zone,
  host_uuid uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'core', 'public', 'pg_temp'
AS $function$
DECLARE
  host RECORD;
BEGIN
  FOR host IN
    SELECT dp.user_id
    FROM core.diagnostico_pool dp
    JOIN public.profiles p ON p.id = dp.user_id
    JOIN public.staff_profiles sp ON sp.id = dp.user_id
    WHERE dp.active = true
      AND p.is_active_core = true
      AND sp.google_calendar_connected = true
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, host.user_id
      FROM core.compute_host_availability(host.user_id, from_date, until_date) a;
  END LOOP;
END;
$function$;

COMMENT ON FUNCTION core.compute_diagnostico_pool_availability(date, date) IS
  'Slots livres agregados das consultoras da lista do Diagnóstico (core.diagnostico_pool ativas, is_active_core e com Google Calendar conectado). Espelha compute_cs_pool_availability, que serve o pool de entrevistas.';

-- NINGUÉM é inserido aqui pela migration: quem apresenta é decisão de
-- operação, e as contas ainda estão sendo criadas. Tabela vazia = nenhum
-- horário oferecido, que é o estado seguro — melhor a tela dizer "fale com
-- seu CS" do que agendar com quem não conduz a apresentação.
