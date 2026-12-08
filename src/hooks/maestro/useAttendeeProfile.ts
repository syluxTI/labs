import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

// BRL-223 Fase 2b: `maestro.business_profiles` foi quarentenada. Os campos
// PESSOAIS (instagram/linkedin/tiktok pessoais) vivem em `shared.profiles`
// (via view `public.profiles`); os campos de EMPRESA (website + handles
// enterprise) vivem em `shared.companies` (via view `public.companies`,
// resolvida por `profiles.company_id`). Estes hooks recompõem/gravam nos dois
// lados mantendo o shape antigo — cohort metadata (event vs paid) segue em
// `event_enrollments` / `paid_subscriptions` e é resolvida separadamente.

export interface AttendeeProfileRow {
  company_name: string | null;
  website: string | null;
  instagram_enterprise: string | null;
  instagram_personal: string | null;
  linkedin_personal: string | null;
  linkedin_company: string | null;
  tiktok_enterprise: string | null;
  tiktok_personal: string | null;
}

const PERSON_FIELDS =
  'company_id, instagram_personal, linkedin_personal, tiktok_personal';
const COMPANY_FIELDS = 'name, website, instagram_handle, linkedin_handle, tiktok_handle';

interface PersonSocialRow {
  company_id: string | null;
  instagram_personal: string | null;
  linkedin_personal: string | null;
  tiktok_personal: string | null;
}

interface CompanySocialRow {
  name: string | null;
  website: string | null;
  instagram_handle: string | null;
  linkedin_handle: string | null;
  tiktok_handle: string | null;
}

export function useAttendeeProfile() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ['maestro-business-profile', user?.id],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<AttendeeProfileRow | null> => {
      const { data: personRaw, error: personErr } = await supabase
        .from('profiles')
        .select(PERSON_FIELDS as '*')
        .eq('id', user!.id)
        .maybeSingle();
      if (personErr || !personRaw) return null;
      const person = personRaw as unknown as PersonSocialRow;

      let company: CompanySocialRow | null = null;
      if (person.company_id) {
        const { data: companyRaw, error: companyErr } = await supabase
          .from('companies')
          .select(COMPANY_FIELDS as '*')
          .eq('id', person.company_id)
          .maybeSingle();
        if (companyErr) return null;
        company = (companyRaw as unknown as CompanySocialRow | null) ?? null;
      }

      return {
        company_name: company?.name ?? null,
        website: company?.website ?? null,
        instagram_enterprise: company?.instagram_handle ?? null,
        instagram_personal: person.instagram_personal ?? null,
        linkedin_personal: person.linkedin_personal ?? null,
        linkedin_company: company?.linkedin_handle ?? null,
        tiktok_enterprise: company?.tiktok_handle ?? null,
        tiktok_personal: person.tiktok_personal ?? null,
      };
    },
  });
}

export interface UpdateAttendeeProfileInput {
  website?: string | null;
  instagram_enterprise?: string | null;
  instagram_personal?: string | null;
  linkedin_personal?: string | null;
  linkedin_company?: string | null;
  tiktok_enterprise?: string | null;
  tiktok_personal?: string | null;
}

/**
 * Update the current user's social/profile fields. Accepts any subset of the
 * supported fields; only keys present in `input` are written. Personal fields
 * go to public.profiles; enterprise fields (website + handles) go to
 * public.companies (resolved via profiles.company_id). Instagram and TikTok
 * handles strip a leading `@`, all fields trim whitespace, and empty strings
 * coerce to null.
 */
export function useUpdateAttendeeProfile() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: UpdateAttendeeProfileInput) => {
      if (!user) throw new Error('Sem sessão ativa.');

      const normalizeIg = (value: string | null | undefined): string | null => {
        if (value == null) return null;
        const trimmed = value.replace(/^@/, '').trim();
        return trimmed ? trimmed : null;
      };
      const normalizeText = (value: string | null | undefined): string | null => {
        if (value == null) return null;
        const trimmed = value.trim();
        return trimmed ? trimmed : null;
      };

      // Campos pessoais → public.profiles.
      const personPayload: Record<string, string | null> = {};
      if ('instagram_personal' in input) personPayload.instagram_personal = normalizeIg(input.instagram_personal);
      if ('linkedin_personal' in input) personPayload.linkedin_personal = normalizeText(input.linkedin_personal);
      // TikTok handles use the same `@username` shape as Instagram.
      if ('tiktok_personal' in input) personPayload.tiktok_personal = normalizeIg(input.tiktok_personal);

      // Campos de empresa → public.companies (mapeando para os nomes shared:
      // instagram_enterprise→instagram_handle, linkedin_company→linkedin_handle,
      // tiktok_enterprise→tiktok_handle).
      const companyPayload: Record<string, string | null> = {};
      if ('website' in input) companyPayload.website = normalizeText(input.website);
      if ('instagram_enterprise' in input) companyPayload.instagram_handle = normalizeIg(input.instagram_enterprise);
      if ('linkedin_company' in input) companyPayload.linkedin_handle = normalizeText(input.linkedin_company);
      if ('tiktok_enterprise' in input) companyPayload.tiktok_handle = normalizeIg(input.tiktok_enterprise);

      if (Object.keys(personPayload).length > 0) {
        const { error } = await supabase
          .from('profiles')
          .update(personPayload as never)
          .eq('id', user.id);
        if (error) throw error;
      }

      if (Object.keys(companyPayload).length > 0) {
        // Resolve a empresa primária do usuário.
        const { data: person, error: personErr } = await supabase
          .from('profiles')
          .select('company_id')
          .eq('id', user.id)
          .maybeSingle();
        if (personErr) throw personErr;
        const companyId = (person as { company_id: string | null } | null)?.company_id ?? null;
        if (!companyId) {
          throw new Error('Cadastre sua empresa em "Editar meus dados" antes de salvar este campo.');
        }
        const { error } = await supabase
          .from('companies')
          .update(companyPayload as never)
          .eq('id', companyId);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-business-profile', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['maestro-my-business-profile', user?.id] });
    },
    onError: (err: Error) => {
      toast({
        title: 'Erro ao atualizar cadastro',
        description: err.message ?? 'Não foi possível atualizar seu perfil.',
        variant: 'destructive',
      });
    },
  });
}
