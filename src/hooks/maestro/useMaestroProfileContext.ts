import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { atlasClient } from '@/integrations/supabase/atlas-client';
import { salusClient } from '@/integrations/supabase/salus-client';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';

/**
 * The standardized "logical profile" of a Maestro user — the same six fields
 * activity edge functions harvest before generating AI output. Mirrors the
 * server-side helper in `supabase/functions/_shared/profile.ts`, but on the
 * frontend so activity components can pre-flight prereq checks (warn the user
 * BEFORE they fill the form, not after submit).
 *
 * Fields are populated in two passes:
 *   1. The user's company in the shared schema (the canonical source —
 *      `maestro.business_profiles` is quarantined, BRL-223 Fase 2b):
 *      profiles.company_id (fallback: first shared.company_products row) →
 *      companies (name→empresa, services_description→produto, segment→nicho,
 *      average_ticket→ticket_medio). Dores NÃO vêm de companies (BRL-295:
 *      dado por produto) — chegam pela varredura de submissões do passo 2
 *      (input da atividade 'onboarding-maestro'). Para usuários vindos do
 *      Atlas ou do Pulso, a dor é buscada na atividade de onboarding do
 *      produto ('onboarding-atlas' / 'onboarding-salus') — Fase 2c.
 *   2. For any field still empty, scan the workspace's last 100
 *      `activity_submissions.input` rows looking for synonym keys.
 *
 * Empty string means "not provided anywhere yet" → pre-flight should flag it.
 */
export type MaestroProfileContext = {
  empresa: string;
  publico: string;
  produto: string;
  nicho: string;
  dores: string;
  ticket_medio: string;
};

const PROFILE_KEY_MAPPINGS: Record<keyof MaestroProfileContext, string[]> = {
  empresa: ['empresa', 'nome_empresa', 'brand_name', 'company_name'],
  publico: [
    'publico',
    'publico_descrito',
    'perfil_atual',
    'para_quem',
    'para',
    'segmento',
    'perfil_ideal',
    'audiencia',
  ],
  produto: ['produto', 'produto_principal', 'produto_servico', 'main_product', 'oferta', 'o_que_vende'],
  ticket_medio: ['ticket_medio', 'average_ticket', 'ticket'],
  nicho: ['nicho', 'segment', 'segmento_atuacao'],
  dores: ['dores', 'dor_principal', 'principal_dor', 'main_pain_points', 'problema', 'problema_resolvido'],
};

const EMPTY: MaestroProfileContext = {
  empresa: '',
  publico: '',
  produto: '',
  nicho: '',
  dores: '',
  ticket_medio: '',
};

export function useMaestroProfileContext() {
  const { user } = useAuthContext();
  // Workspace compartilhado (BRL-223 Fase 2b): a varredura de submissões
  // inclui as dos sócios, para que campos preenchidos por um sócio valham
  // como contexto para os demais.
  const { memberIds } = useMaestroWorkspaceMembers();
  return useQuery({
    queryKey: ['maestro-profile-context', user?.id, memberIds],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async (): Promise<MaestroProfileContext> => {
      const profile: MaestroProfileContext = { ...EMPTY };

      // 1. Canonical: the user's company in the shared schema
      // (maestro.business_profiles is quarantined). profiles.company_id,
      // with a fallback on the first shared.users_companies row.
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('company_id')
        .eq('id', user!.id)
        .maybeSingle();

      let companyId = (profileRow as { company_id?: string | null } | null)?.company_id ?? null;
      if (!companyId) {
        const { data: cpRow } = await supabase
          .schema('shared')
          .from('users_companies')
          .select('company_id')
          .eq('user_id', user!.id)
          .limit(1)
          .maybeSingle();
        companyId = (cpRow as { company_id?: string | null } | null)?.company_id ?? null;
      }

      if (companyId) {
        const { data: company } = await supabase
          .from('companies')
          .select('name, services_description, segment, average_ticket')
          .eq('id', companyId)
          .maybeSingle();
        if (company) {
          if (typeof company.name === 'string' && company.name.trim()) {
            profile.empresa = company.name.trim();
          }
          if (typeof company.services_description === 'string' && company.services_description.trim()) {
            profile.produto = company.services_description.trim();
          }
          if (typeof company.segment === 'string' && company.segment.trim()) {
            profile.nicho = company.segment.trim();
          }
          // PostgREST returns Postgres `numeric` columns as STRINGS to preserve
          // precision — so `average_ticket` arrives as e.g. "347", not 347.
          // Accept both shapes; reject anything else as missing.
          const ticket = company.average_ticket as unknown;
          if (typeof ticket === 'number' && Number.isFinite(ticket) && ticket > 0) {
            profile.ticket_medio = String(ticket);
          } else if (typeof ticket === 'string' && ticket.trim().length > 0 && Number(ticket) > 0) {
            profile.ticket_medio = ticket.trim();
          }
        }
      }

      const fields = Object.keys(PROFILE_KEY_MAPPINGS) as (keyof MaestroProfileContext)[];

      // 1b. Atlas fallback. Fase 2c: os campos de empresa desses usuários já
      // vêm do shared nos passos anteriores (atlas-enroll grava shared.profiles
      // + shared.companies). O que o shared não guarda — por decisão da
      // BRL-295 — é a dor, que vive no input da atividade sintética
      // 'onboarding-atlas'. Sem isto, as atividades do Maestro embutidas no
      // Atlas (ex.: "Calendário de Conteúdo") mandam o aluno "completar
      // cadastro" mesmo com o cadastro preenchido. Espelha o
      // fetchProfileFromHistory do backend.
      if (!profile.dores) {
        const { data: atlasOnboarding } = await atlasClient
          .from('activity_submissions')
          .select('input')
          .eq('user_id', user!.id)
          .eq('activity_key', 'onboarding-atlas')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const row = atlasOnboarding as { input?: unknown } | null;
        const input = (row?.input ?? null) as Record<string, unknown> | null;
        const pains = input?.main_pain_points;
        if (typeof pains === 'string' && pains.trim()) {
          profile.dores = pains.trim();
        }
      }

      // 1c. Salus (Pulso) fallback. Fase 2c: os campos de empresa desses
      // usuários já vêm do shared nos passos anteriores (salus-enroll grava
      // shared.profiles + shared.companies). O que o shared não guarda — por
      // decisão da BRL-295 — é a dor, que vive no input da atividade sintética
      // 'onboarding-salus'. Para um usuário nativo do Maestro não há submissão
      // salus, então isto é no-op.
      if (!profile.dores) {
        const { data: salusOnboarding } = await salusClient
          .from('activity_submissions')
          .select('input')
          .eq('user_id', user!.id)
          .eq('activity_key', 'onboarding-salus')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const row = salusOnboarding as { input?: unknown } | null;
        const input = (row?.input ?? null) as Record<string, unknown> | null;
        const pains = input?.main_pain_points;
        if (typeof pains === 'string' && pains.trim()) {
          profile.dores = pains.trim();
        }
      }

      if (fields.every((f) => profile[f])) return profile;

      // 2. Fallback: scan the workspace's submission inputs for any field
      // still empty.
      const { data: submissions } = await maestroClient
        .from('activity_submissions')
        .select('input')
        .in('user_id', memberIds)
        .order('created_at', { ascending: false })
        .limit(100);

      for (const row of submissions ?? []) {
        const input = (row.input ?? {}) as Record<string, unknown>;
        for (const field of fields) {
          if (profile[field]) continue;
          for (const key of PROFILE_KEY_MAPPINGS[field]) {
            const v = input[key];
            if (typeof v === 'string' && v.trim().length > 0) {
              profile[field] = v.trim();
              break;
            }
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
              profile[field] = String(v);
              break;
            }
          }
        }
        if (fields.every((f) => profile[f])) break;
      }

      return profile;
    },
  });
}
