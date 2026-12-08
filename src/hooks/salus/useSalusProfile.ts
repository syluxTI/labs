import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { numericToRevenueBracket } from '@/components/maestro/enrollment-form-helpers';

// Cadastro do usuário Pulso. Fase 2c: a fonte deixou de ser
// salus.business_profiles e passou a ser shared.profiles (pessoa) +
// shared.companies (empresa) + a atividade sintética 'onboarding-salus'
// (dores/expectativas, que são dado DO PRODUTO — BRL-295, não podem virar
// coluna de empresa).
//
// A interface abaixo preserva as CHAVES antigas de business_profiles para que
// EditarDadosPage, useMustCompleteSalusSetup e SalusLayout não precisem
// conhecer o novo schema. Espelha fetchSalusBusinessProfile em
// supabase/functions/_shared/profile.ts — mudou aqui, mude lá.

export interface SalusBusinessProfile {
  user_id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  company_id: string | null;
  company_name: string | null;
  segment: string | null;
  main_product: string | null;
  years_in_business: number | null;
  number_employees: number | null;
  // Rótulo de faixa. A coluna shared é NUMERIC; convertemos na leitura para o
  // <select> do formulário continuar recebendo o que espera.
  current_monthly_revenue: string | null;
  projected_annual_revenue: number | null;
  average_ticket: number | null;
  has_partners: boolean | null;
  main_pain_points: string | null;
  salus_expectations: string | null;
  website: string | null;
  instagram_enterprise: string | null;
  instagram_personal: string | null;
  linkedin_personal: string | null;
  linkedin_company: string | null;
}

const toInt = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

const toNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function useSalusProfile() {
  const { user } = useAuthContext();

  return useQuery({
    queryKey: ['salus-my-business-profile', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<SalusBusinessProfile | null> => {
      const userId = user!.id;

      const { data: person, error: personError } = await supabase
        .schema('shared')
        .from('profiles')
        .select(
          'id, full_name, email, phone, instagram_personal, linkedin_personal',
        )
        .eq('id', userId)
        .maybeSingle();
      if (personError) throw personError;
      if (!person) return null;

      // Empresa do usuário: pertença mais antiga em users_companies (Fase 3
      // TI-390 — profiles não tem mais company_id). A ordem replica
      // shared.user_first_company (granted_at, company_id) e é a mesma de
      // salus-save-profile: sem ordem explícita, quem tem mais de uma pertença
      // poderia ver uma empresa aqui e gravar em outra no save.
      const { data: memberships } = await supabase
        .schema('shared')
        .from('users_companies')
        .select('company_id')
        .eq('user_id', userId)
        .order('granted_at', { ascending: true })
        .order('company_id', { ascending: true })
        .limit(1);
      const companyId: string | null =
        (memberships?.[0]?.company_id as string | null) ?? null;

      let company: Record<string, unknown> | null = null;
      if (companyId) {
        const { data, error } = await supabase
          .schema('shared')
          .from('companies')
          .select(
            'id, name, segment, services_description, years_in_business, number_employees, current_monthly_revenue, projected_annual_revenue, average_ticket, has_partners, website, instagram_handle, linkedin_handle',
          )
          .eq('id', companyId)
          .maybeSingle();
        if (error) throw error;
        company = data as Record<string, unknown> | null;
      }

      const { data: onboarding } = await supabase
        .schema('salus')
        .from('activity_submissions')
        .select('input')
        .eq('user_id', userId)
        .eq('activity_key', 'onboarding-salus')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      const input = (onboarding?.input ?? null) as Record<string, unknown> | null;

      return {
        user_id: userId,
        email: (person.email as string | null) ?? null,
        full_name: (person.full_name as string | null) ?? null,
        phone: (person.phone as string | null) ?? null,
        company_id: companyId,
        company_name: (company?.name as string | null) ?? null,
        segment: (company?.segment as string | null) ?? null,
        main_product: (company?.services_description as string | null) ?? null,
        years_in_business: toInt(company?.years_in_business),
        number_employees: toInt(company?.number_employees),
        current_monthly_revenue: numericToRevenueBracket(
          toNum(company?.current_monthly_revenue),
        ),
        projected_annual_revenue: toNum(company?.projected_annual_revenue),
        average_ticket: toNum(company?.average_ticket),
        has_partners: (company?.has_partners as boolean | null) ?? null,
        main_pain_points: (input?.main_pain_points as string | null) ?? null,
        salus_expectations: (input?.salus_expectations as string | null) ?? null,
        website: (company?.website as string | null) ?? null,
        instagram_enterprise: (company?.instagram_handle as string | null) ?? null,
        instagram_personal: (person.instagram_personal as string | null) ?? null,
        linkedin_personal: (person.linkedin_personal as string | null) ?? null,
        linkedin_company: (company?.linkedin_handle as string | null) ?? null,
      };
    },
  });
}
