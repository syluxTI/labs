-- Onboarding compartilhado entre donos da mesma empresa.
--
-- Problema: public.user_onboarding é keyed por user_id e gateia toda a jornada
-- do cliente. Quando uma empresa tem vários donos (contas diferentes, mesmo
-- company_id), um dono que ainda não fez o onboarding é forçado a refazê-lo e
-- não enxerga o diagnóstico/devolutiva já concluídos pela empresa.
--
-- Esta função diz se a empresa do usuário logado já concluiu o onboarding por
-- QUALQUER um de seus membros. SECURITY DEFINER porque a RLS de user_onboarding
-- só permite o usuário ler a própria linha; aqui precisamos cruzar as linhas dos
-- demais membros da empresa sem expor seus dados (a função só retorna um boolean).
--
-- A regra de "completo" espelha useOnboardingProgress (src/hooks/useOnboarding.tsx):
-- completed_at preenchido OU as 3 etapas (palavras_ceo, modo_trabalho, sobre_programa).
-- Mantenha as duas em sincronia se a regra mudar.

create or replace function public.is_my_company_onboarding_complete()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.user_onboarding uo
    join public.profiles p on p.id = uo.user_id
    where p.company_id = (select company_id from public.profiles where id = auth.uid())
      and (
        uo.completed_at is not null
        or (uo.palavras_ceo_completed and uo.modo_trabalho_completed and uo.sobre_programa_completed)
      )
  );
$$;

grant execute on function public.is_my_company_onboarding_complete() to authenticated;
