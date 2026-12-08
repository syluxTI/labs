-- SECURITY DEFINER wrappers so the clint-poll edge function can acquire/release
-- a Postgres advisory lock via PostgREST RPC. The function uses these to
-- serialize concurrent runs — if pg_cron fires another invocation while a
-- previous one is still working, the second exits with skipped:"locked".

create or replace function public.clint_poll_try_lock(p_key bigint)
returns boolean
language sql
security definer
set search_path = public
as $$
  select pg_try_advisory_lock(p_key);
$$;

create or replace function public.clint_poll_unlock(p_key bigint)
returns boolean
language sql
security definer
set search_path = public
as $$
  select pg_advisory_unlock(p_key);
$$;

revoke all on function public.clint_poll_try_lock(bigint) from public;
revoke all on function public.clint_poll_unlock(bigint) from public;
grant execute on function public.clint_poll_try_lock(bigint) to service_role;
grant execute on function public.clint_poll_unlock(bigint) to service_role;
