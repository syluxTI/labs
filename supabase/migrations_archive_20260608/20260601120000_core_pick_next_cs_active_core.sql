-- CORE round-robin de CS: respeitar o flag de disponibilidade do CORE.
--
-- core.pick_next_cs() filtrava por `p.is_active = true`, que é o switch do
-- VANGUARD. Depois que 20260601000000_profiles_is_active_core.sql separou os
-- flags (is_active = Vanguard, is_active_core = CORE), o round-robin continuou
-- olhando o flag errado: um CS marcado como indisponível no CORE
-- (is_active_core=false) ainda recebia engagements novos, e um CS desativado no
-- Vanguard (is_active=false) ficava de fora do CORE indevidamente.
--
-- Passa a filtrar por is_active_core (default true → ninguém é removido sem ação
-- explícita do admin na carteira).

CREATE OR REPLACE FUNCTION core.pick_next_cs()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'shared', 'core', 'public', 'pg_temp'
AS $function$
  WITH cs_pool AS (
    SELECT ur.user_id, p.email
    FROM shared.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.role = 'cs'
      AND p.is_active_core = true
      AND p.email NOT LIKE '%.teste@vanguard.com.br'
      AND p.email NOT LIKE '%.test@vanguard.com.br'
      AND p.email NOT LIKE 'cs.teste@%'
      AND p.email NOT LIKE 'cs.test@%'
  ),
  loads AS (
    SELECT
      pool.user_id,
      pool.email,
      COUNT(e.id) AS active_engagements
    FROM cs_pool pool
    LEFT JOIN core.engagements e
      ON e.cs_user_id = pool.user_id
     AND e.status NOT IN ('cancelled', 'completed')
    GROUP BY pool.user_id, pool.email
  )
  SELECT user_id
  FROM loads
  ORDER BY active_engagements ASC, email ASC
  LIMIT 1;
$function$;

COMMENT ON FUNCTION core.pick_next_cs() IS
  'Retorna o user_id do CS com menos engagements ativos (status != cancelled/completed). Filtra por is_active_core (disponibilidade no CORE). Tiebreaker: email ASC. Exclui usuarios de teste. NULL quando nenhum CS elegível existe.';
