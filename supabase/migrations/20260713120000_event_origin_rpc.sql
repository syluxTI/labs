-- BRL: origem de evento de contas de cliente, legível pelo staff no frontend.
--
-- Problema: contas nascidas em evento (Atlas/Pulso/Maestro) que depois viraram
-- cliente "normal" (empresa + role client + produto liberado) perdem todos os
-- rastros legíveis pelo client: a linha de event_enrollments é removida na
-- promoção e o metadata `enrolled_via` mora em auth.users, que o frontend não
-- lê. Em jul/2026 nenhum sinal sozinho cobria todo mundo:
--   - enrolled_via: contas antigas (pré-metadata) não têm;
--   - entitlements atlas/salus: quem veio de evento Maestro não tem;
--   - event_enrollments: apagada quando a conta é promovida a paga.
--
-- Esta função combina os três sinais e devolve o produto de evento de origem
-- ('atlas' | 'pulso' | 'maestro') ou NULL para cadastro direto. SECURITY
-- DEFINER para enxergar auth.users e os schemas de evento; gated por
-- is_internal_staff.

create or replace function shared.get_event_origins(p_user_ids uuid[])
returns table (user_id uuid, origin text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.user_id, o.origin
  from (
    select u.id as user_id,
      coalesce(
        case u.raw_user_meta_data->>'enrolled_via'
          when 'atlas_event' then 'atlas'
          when 'salus_event' then 'pulso'
          when 'maestro_event' then 'maestro'
        end,
        case when exists (
          select 1 from shared.user_entitlements ue
          where ue.user_id = u.id and ue.product = 'atlas'
        ) then 'atlas' end,
        case when exists (
          select 1 from shared.user_entitlements ue
          where ue.user_id = u.id and ue.product = 'salus'
        ) then 'pulso' end,
        case when exists (
          select 1 from atlas.event_enrollments e where e.user_id = u.id
        ) then 'atlas' end,
        case when exists (
          select 1 from salus.event_enrollments e where e.user_id = u.id
        ) then 'pulso' end,
        case when exists (
          select 1 from maestro.event_enrollments e where e.user_id = u.id
        ) then 'maestro' end
      ) as origin
    from auth.users u
    where u.id = any(p_user_ids)
      and public.is_internal_staff(auth.uid())
  ) o
  where o.origin is not null
$$;

revoke all on function shared.get_event_origins(uuid[]) from public;
revoke all on function shared.get_event_origins(uuid[]) from anon;
grant execute on function shared.get_event_origins(uuid[]) to authenticated;
