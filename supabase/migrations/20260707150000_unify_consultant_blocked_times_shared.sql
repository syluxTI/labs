-- BRL-222 (Fase 1 do plano de consolidação de redundâncias)
-- Unifica os bloqueios de agenda de consultor numa única tabela
-- shared.consultant_blocked_times, com coluna de proveniência `product`.
--
-- Antes: core.consultant_blocked_times (25 linhas, motor core) e
-- public.consultant_blocked_times (0 linhas, motor vanguard) coexistiam e cada
-- motor só enxergava a própria — um consultor bloqueado num portal seguia
-- livre no outro. Agora um bloqueio vale nos dois motores; `product` registra
-- em qual produto ele foi criado.

-- 1) Move a tabela do core para shared (dados, índices, grants e RLS vêm junto).
alter table core.consultant_blocked_times set schema shared;

-- 2) Proveniência: as linhas existentes são todas do core. Escritas novas devem
--    declarar o produto explicitamente (default removido para um writer
--    esquecido falhar em vez de rotular errado em silêncio).
alter table shared.consultant_blocked_times
  add column product public.product_name not null default 'core';
alter table shared.consultant_blocked_times
  alter column product drop default;

-- 2b) Integridade referencial que faltava desde a criação da tabela no core
--     (mesma convenção de consultant_holiday_overrides). Verificado em prod:
--     zero linhas órfãs.
alter table shared.consultant_blocked_times
  add constraint consultant_blocked_times_consultant_id_fkey
  foreign key (consultant_id) references auth.users(id) on delete cascade;
alter table shared.consultant_blocked_times
  add constraint consultant_blocked_times_created_by_fkey
  foreign key (created_by) references auth.users(id) on delete set null;

-- 3) Policies: mescla as semânticas das duas tabelas de origem. A leitura
--    precisa ser de qualquer autenticado (os fluxos de agendamento do cliente
--    vanguard leem os bloqueios para montar a disponibilidade); escrita segue
--    staff interno, com update/delete do próprio consultor ou admin/director.
drop policy if exists "core.consultant_blocked_times: staff read" on shared.consultant_blocked_times;
drop policy if exists "core.consultant_blocked_times: staff insert" on shared.consultant_blocked_times;
drop policy if exists "core.consultant_blocked_times: own update" on shared.consultant_blocked_times;
drop policy if exists "core.consultant_blocked_times: own delete" on shared.consultant_blocked_times;

create policy "consultant_blocked_times: authenticated read"
  on shared.consultant_blocked_times for select
  using (auth.uid() is not null);

create policy "consultant_blocked_times: staff insert"
  on shared.consultant_blocked_times for insert
  with check (public.is_internal_staff(auth.uid()));

create policy "consultant_blocked_times: own/admin update"
  on shared.consultant_blocked_times for update
  using (
    consultant_id = auth.uid()
    or public.has_role(auth.uid(), 'admin'::public.app_role)
    or public.has_role(auth.uid(), 'director'::public.app_role)
  )
  with check (
    consultant_id = auth.uid()
    or public.has_role(auth.uid(), 'admin'::public.app_role)
    or public.has_role(auth.uid(), 'director'::public.app_role)
  );

create policy "consultant_blocked_times: own/admin delete"
  on shared.consultant_blocked_times for delete
  using (
    consultant_id = auth.uid()
    or public.has_role(auth.uid(), 'admin'::public.app_role)
    or public.has_role(auth.uid(), 'director'::public.app_role)
  );

-- 4) compute_host_availability passa a ler a tabela no novo schema. Sem filtro
--    de product: bloqueio de qualquer produto torna o host indisponível.
create or replace function core.compute_host_availability(host_uuid uuid, from_date date, until_date date)
 returns table(available_date date, start_time time without time zone, end_time time without time zone)
 language plpgsql
 stable security definer
 set search_path to 'core', 'public', 'pg_temp'
as $function$
DECLARE
  slot record;
  d date;
  per_day_count int;
BEGIN
  FOR d IN
    SELECT generate_series(from_date, until_date, interval '1 day')::date
  LOOP
    IF extract(isodow FROM d) IN (6, 7) THEN
      CONTINUE;
    END IF;

    SELECT
      (SELECT count(*) FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed'))
      +
      (SELECT count(*) FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed'))
    INTO per_day_count;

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
        SELECT 1 FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed')
          AND NOT (
            slot.st >= s.end_time + INTERVAL '30 minutes'
            OR slot.et + INTERVAL '30 minutes' <= s.start_time
          )
      ) THEN
        CONTINUE;
      END IF;

      IF EXISTS (
        SELECT 1 FROM core.meetings m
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
$function$;

-- 5) A tabela vanguard legada (0 linhas) sai de cena; o código passa a usar a
--    shared na mesma entrega.
drop table public.consultant_blocked_times;
