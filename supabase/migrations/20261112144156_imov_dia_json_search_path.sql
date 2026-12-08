create or replace function public.imov_dia_json(p_data date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select v.payload from public.imov_dias_payload v where v.data = p_data
$$;

revoke execute on function public.imov_dia_json(date) from public, anon;
grant execute on function public.imov_dia_json(date) to authenticated;;
