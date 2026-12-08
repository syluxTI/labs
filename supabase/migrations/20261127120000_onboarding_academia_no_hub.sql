-- Aba Onboarding do Hub: alunos da Academia Empresarial do Gestor.
--
-- A aba só listava os formulários pós-contrato do ClickSign
-- (list_onboarding_form_submissions: Iron e Vanguard). O aluno da Academia
-- nunca passa por ali: entra pelo convite do CS (Liberar acesso › Enviar
-- convite), que desde 20261125230000 cria/escolhe a empresa e libera o produto
-- nela; o cadastro põe a pessoa na empresa e cria a matrícula. Resultado: o CS
-- buscava o aluno na aba Onboarding pelo nome e não achava, nem quando ele
-- recebeu o acesso.
--
-- list_onboarding_academia devolve uma linha por aluno, com o mesmo gate de
-- leitura da aba (can_view_onboarding_forms: admin, CS e consultor):
--   * uma por matrícula (academia.matriculas), com o convite da Academia mais
--     recente do e-mail, a conta, o acesso liberado (criação da matrícula) e os
--     dias de acesso à Academia (academia.acessos_diarios);
--   * uma por convite da Academia cujo e-mail ainda não tem matrícula
--     (convite enviado, aberto, ou conta criada sem o acesso ter saído).
-- Equipe interna fica de fora (o CS testa o convite no próprio e-mail).
--
-- Só leitura: corrigir dados do aluno continua na aba Usuários.

create or replace function public.list_onboarding_academia()
returns table (
  linha_key text,
  user_id uuid,
  matricula_id uuid,
  invite_id uuid,
  nome text,
  email text,
  empresa text,
  company_id uuid,
  -- Matrícula: ativa | pausada | concluida | cancelada. Sem matrícula:
  -- convite_enviado | convite_aberto | aguardando_acesso (já tem conta).
  status text,
  etapa text,
  progresso_pct numeric,
  convite_enviado_em timestamptz,
  convite_aberto_em timestamptz,
  convite_enviado_por text,
  produtos_liberados_em timestamptz,
  produtos_erro text,
  conta_criada_em timestamptz,
  ultimo_login_em timestamptz,
  acesso_liberado_em timestamptz,
  trilha_aberta_em timestamptz,
  concluida_em timestamptz,
  primeiro_acesso_em date,
  ultimo_acesso_em date,
  dias_com_acesso integer,
  cs_nome text,
  acesso_expira_em date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_view_onboarding_forms() then
    raise exception 'Sem permissão para ver o onboarding.'
      using errcode = '42501';
  end if;

  return query
  with convites as (
    -- O convite da Academia mais recente de cada e-mail.
    select distinct on (lower(btrim(ci.client_email)))
           ci.id,
           lower(btrim(ci.client_email)) as email_norm,
           ci.client_email,
           ci.client_name,
           ci.sent_at,
           ci.opened_at,
           ci.sent_by,
           ci.produtos_liberados_em,
           ci.produtos_erro,
           coalesce(ci.company_id, ci.produtos_company_id) as company_id
      from public.client_invites ci
     where 'academia'::public.product_name = any (ci.products)
     order by lower(btrim(ci.client_email)), ci.sent_at desc
  ),
  alunos as (
    select m.id as matricula_id,
           m.user_id,
           m.company_id,
           m.status,
           m.etapa,
           m.progresso_pct,
           m.created_at,
           m.trilha_aberta_em,
           m.completed_at,
           m.cs_user_id,
           coalesce(p.email, u.email) as email,
           lower(btrim(coalesce(p.email, u.email))) as email_norm,
           p.full_name,
           u.created_at as conta_criada_em,
           u.last_sign_in_at
      from academia.matriculas m
      join auth.users u on u.id = m.user_id
      left join shared.profiles p on p.id = m.user_id
     where not shared.is_staff_v2(m.user_id)
  ),
  perfis as (
    -- Conta de quem só tem convite (o mais antigo com o e-mail, como
    -- aplicar_convite).
    select distinct on (lower(btrim(p.email)))
           lower(btrim(p.email)) as email_norm,
           p.id,
           p.full_name
      from shared.profiles p
     where p.email is not null
     order by lower(btrim(p.email)), p.created_at
  )
  select q.*
    from (
  -- 1. Alunos matriculados. Os nomes das colunas do UNION vêm daqui.
  select 'matricula:' || a.matricula_id::text as linha_key,
         a.user_id as user_id,
         a.matricula_id as matricula_id,
         c.id as invite_id,
         coalesce(nullif(btrim(a.full_name), ''), nullif(btrim(c.client_name), ''), a.email) as nome,
         a.email as email,
         co.name as empresa,
         a.company_id as company_id,
         a.status::text as status,
         a.etapa::text as etapa,
         a.progresso_pct as progresso_pct,
         c.sent_at as convite_enviado_em,
         c.opened_at as convite_aberto_em,
         sp.full_name as convite_enviado_por,
         c.produtos_liberados_em as produtos_liberados_em,
         c.produtos_erro as produtos_erro,
         a.conta_criada_em as conta_criada_em,
         a.last_sign_in_at as ultimo_login_em,
         a.created_at as acesso_liberado_em,
         a.trilha_aberta_em as trilha_aberta_em,
         a.completed_at as concluida_em,
         ad.primeiro as primeiro_acesso_em,
         ad.ultimo as ultimo_acesso_em,
         ad.dias as dias_com_acesso,
         cs.full_name as cs_nome,
         ce.expires_at::date as acesso_expira_em
    from alunos a
    left join convites c on c.email_norm = a.email_norm
    left join shared.companies co on co.id = a.company_id
    left join shared.profiles sp on sp.id = c.sent_by
    left join shared.profiles cs on cs.id = a.cs_user_id
    left join lateral (
      select min(d.dia) as primeiro, max(d.dia) as ultimo, count(*)::integer as dias
        from academia.acessos_diarios d
       where d.matricula_id = a.matricula_id
    ) ad on true
    left join lateral (
      -- Sem prazo (expires_at null) ganha de qualquer data.
      select e.expires_at
        from shared.company_entitlements e
       where e.company_id = a.company_id
         and e.product = 'academia'::public.product_name
         and e.status in ('active', 'trialing')
       order by e.expires_at desc nulls first
       limit 1
    ) ce on true

  union all

  -- 2. Convidados que ainda não têm matrícula.
  select 'convite:' || c.id::text,
         pf.id,
         null::uuid,
         c.id,
         coalesce(nullif(btrim(pf.full_name), ''), nullif(btrim(c.client_name), ''), c.client_email),
         c.client_email,
         co.name,
         c.company_id,
         case
           when pf.id is not null then 'aguardando_acesso'
           when c.opened_at is not null then 'convite_aberto'
           else 'convite_enviado'
         end,
         null::text,
         null::numeric,
         c.sent_at,
         c.opened_at,
         sp.full_name,
         c.produtos_liberados_em,
         c.produtos_erro,
         u.created_at,
         u.last_sign_in_at,
         null::timestamptz,
         null::timestamptz,
         null::timestamptz,
         null::date,
         null::date,
         0,
         null::text,
         null::date
    from convites c
    left join perfis pf on pf.email_norm = c.email_norm
    left join auth.users u on u.id = pf.id
    left join shared.companies co on co.id = c.company_id
    left join shared.profiles sp on sp.id = c.sent_by
   where not exists (select 1 from alunos a where a.email_norm = c.email_norm)
     and (pf.id is null or not shared.is_staff_v2(pf.id))
    ) q
   order by coalesce(q.acesso_liberado_em, q.convite_enviado_em) desc nulls last;
end;
$$;

comment on function public.list_onboarding_academia() is
  'Aba Onboarding do Hub: alunos da Academia (matrículas + convites da Academia ainda sem matrícula) com convite, conta, acesso liberado e dias de acesso. Gate de leitura can_view_onboarding_forms (admin, CS, consultor).';

revoke execute on function public.list_onboarding_academia()
  from public, anon;
grant execute on function public.list_onboarding_academia()
  to authenticated, service_role;

notify pgrst, 'reload schema';
