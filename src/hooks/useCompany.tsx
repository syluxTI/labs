import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { useUserCompanies } from './useUserCompanies';
import { useActiveCompanyId } from '@/lib/activeCompany';
import { addBreadcrumb } from '@/lib/sentry';

interface Company {
  id: string;
  name: string;
  trading_name: string | null;
  cnpj: string | null;
  segment: string | null;
  number_employees: string | null;
  website: string | null;
  logo_url: string | null;
  journey_status: string;
  source: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  // Respostas do typeform /perfil-empresa — vivem em vanguard.company_data
  // (BRL-295: dado de produto fora do shared), mescladas aqui porque os gates
  // de Dashboard/Onboarding/PerfilEmpresa leem company.main_pain_points.
  main_pain_points: string | null;
  vanguard_expectations: string | null;
}

interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  company_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// Hook para buscar perfil do usuário atual
export function useProfile() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async (): Promise<Profile | null> => {
      if (!user) return null;

      // maybeSingle so users without a profiles row (newly created, deleted,
      // or RLS-filtered) get null instead of a PGRST116 thrown into Sentry.
      // Downstream consumers (useUserCompany) already gate on profile?.company_id.
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      return data;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
}

// Hook para buscar a empresa ATIVA do usuário.
//
// Resolve o switcher de /produtos (lib/activeCompany), não apenas a empresa
// primária:
//   * Se houver um pick salvo que ainda seja uma empresa do usuário (dono ou
//     membro via shared.company_products), abre essa empresa.
//   * Senão, cai na empresa primária (profiles.company_id).
// Como `company` é espelhada no AuthContext e lida por ~40 telas/hooks, isto faz
// TODO o produto (Vanguard etc.) abrir escopado à empresa selecionada, em vez de
// sempre à empresa primária — corrige o membro que escolhia outra empresa e
// ainda abria o produto como a primária.
export function useUserCompany() {
  const { user } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const { data: companies = [], isLoading: companiesLoading } = useUserCompanies();
  const storedActiveId = useActiveCompanyId(user?.id);

  // Valida o pick salvo contra as empresas do usuário (um membro pode ter sido
  // removido). Enquanto a lista carrega, só seguramos a resolução quando há um
  // pick salvo a validar — assim usuário de empresa única (sem pick) resolve a
  // primária imediatamente, sem flash; e quem escolheu uma secundária não abre
  // a primária por um instante antes de trocar.
  const validActiveId =
    storedActiveId && companies.some((c) => c.id === storedActiveId)
      ? storedActiveId
      : null;
  const resolving = !!storedActiveId && companiesLoading;
  const effectiveCompanyId = resolving
    ? null
    : validActiveId ?? profile?.company_id ?? null;

  const companyQuery = useQuery({
    queryKey: ['company', effectiveCompanyId],
    queryFn: async (): Promise<Company | null> => {
      if (!effectiveCompanyId) return null;

      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('id', effectiveCompanyId)
        .single();

      if (error) throw error;

      // Perfil vanguard da empresa (dores/expectativas do typeform). Sem linha
      // ainda = typeform não respondido → campos null (o gate do Dashboard
      // manda para /perfil-empresa).
      const { data: vp, error: vpError } = await supabase
        .schema('vanguard')
        .from('company_data' as never)
        .select('main_pain_points, vanguard_expectations')
        .eq('company_id', effectiveCompanyId)
        .maybeSingle<{ main_pain_points: string | null; vanguard_expectations: string | null }>();

      if (vpError) throw vpError;

      return {
        ...(data as Omit<Company, 'main_pain_points' | 'vanguard_expectations'>),
        main_pain_points: vp?.main_pain_points ?? null,
        vanguard_expectations: vp?.vanguard_expectations ?? null,
      } as Company;
    },
    enabled: !!effectiveCompanyId,
  });

  return {
    company: companyQuery.data,
    profile,
    isLoading: profileLoading || resolving || companyQuery.isLoading,
    error: companyQuery.error,
  };
}

// Hook para atualizar perfil
export function useUpdateProfile() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (updates: Partial<Profile>) => {
      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', user?.id] });
    },
  });
}

// Hook para buscar a role única do usuário
export function useUserRole() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['user-role', user?.id],
    queryFn: async (): Promise<string | null> => {
      if (!user) return null;

      const { data, error } = await supabase
        .schema('shared')
        .from('user_roles_v2')
        .select('role')
        .eq('user_id', user.id)
        .eq('product', 'vanguard')
        .maybeSingle();

      if (error) throw error;

      return data?.role ?? null;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
}

// Backward compat: returns array with single role
export function useUserRoles() {
  const { data: role, isLoading } = useUserRole();
  return {
    data: role ? [role] : [],
    isLoading,
  };
}

// Hook para verificar se usuário é staff interno
export function useIsInternalStaff() {
  const { data: role, isLoading } = useUserRole();
  
  const internalRoles = ['admin', 'director', 'consultant', 'cs'];
  const isStaff = role ? internalRoles.includes(role) : false;

  return {
    isStaff,
    isLoading,
    role,
  };
}
