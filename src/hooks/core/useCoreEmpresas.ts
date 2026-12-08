import { useQuery } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import { PILARES, type Fase, type Pilar } from "@/lib/core-methodology";
import type { DocPilar } from "@/lib/core-consultant-attention";
import { fetchPendingDocsByEngagement } from "@/hooks/core/usePendingDocReviews";

type EngagementRow = CoreDatabase["core"]["Tables"]["engagements"]["Row"];
type CycleRow = CoreDatabase["core"]["Tables"]["cycles"]["Row"];
type MeetingRow = CoreDatabase["core"]["Tables"]["meetings"]["Row"];
type ParticipantRow =
  CoreDatabase["core"]["Tables"]["engagement_participants"]["Row"];
type LeaderContactRow =
  CoreDatabase["core"]["Tables"]["leader_contacts"]["Row"];

export interface EmpresaSummary {
  company_id: string;
  company_name: string | null;
  company_trading_name: string | null;
  company_segment: string | null;
  company_logo_url: string | null;
  company_cnpj: string | null;
  total_engagements: number;
  active_engagement_id: string | null;
  active_engagement_status: string | null;
  active_cycle: CycleRow | null;
  current_fase: Fase | null;
  created_at: string | null;
  /** Conjunto de user_ids (cs ou consultant) que aparecem nos ciclos
   * dessa empresa. Usado pra decidir se a empresa entra na "Minha
   * carteira" do user atual. */
  staff_user_ids: string[];
  /** Pilares priorizados do ciclo ativo (definidos no fim da Priorização),
   * validados contra PILARES. Insumo do "Minhas empresas" do consultor
   * especialista (BRL-208). */
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  /** Docs de onboarding pending de revisão, somados em TODOS os
   * engagements da empresa. Contagem por pilar cru do slot
   * (inclui 'financeiro'). */
  pending_docs_total: number;
  pending_docs_by_pilar: Partial<Record<DocPilar, number>>;
}

const asPilar = (value: string | null | undefined): Pilar | null =>
  value && (PILARES as readonly string[]).includes(value)
    ? (value as Pilar)
    : null;

/**
 * Lista de empresas com algum engagement no CORE (ativos ou completos).
 * Agregação: total de engagements + engagement ativo mais recente + ciclo
 * mais recente + fase atual.
 *
 * RLS: staff vê todas; dono/líder vê só as próprias (filtragem implícita
 * via `core.engagements` policies).
 */
export function useCoreEmpresas() {
  return useQuery({
    queryKey: ["core", "empresas"] as const,
    queryFn: async (): Promise<EmpresaSummary[]> => {
      const { data: engagementsData, error: engErr } = await coreClient
        .from("engagements")
        .select("*")
        .order("created_at", { ascending: false });
      if (engErr) throw engErr;
      const engagements = (engagementsData ?? []) as EngagementRow[];
      if (engagements.length === 0) return [];

      const engagementIds = engagements.map((e) => e.id);
      const [{ data: cyclesData }, pendingDocsByEngagement] = await Promise.all([
        coreClient
          .from("cycles")
          .select("*")
          .in("engagement_id", engagementIds)
          .order("cycle_number", { ascending: false }),
        fetchPendingDocsByEngagement(engagementIds),
      ]);
      const cycles = (cyclesData ?? []) as CycleRow[];

      // Group engagements by company; pick the most recent (already sorted by created_at desc)
      const byCompany = new Map<
        string,
        { engagements: EngagementRow[]; companyId: string }
      >();
      for (const e of engagements) {
        const bucket = byCompany.get(e.company_id) ?? {
          engagements: [],
          companyId: e.company_id,
        };
        bucket.engagements.push(e);
        byCompany.set(e.company_id, bucket);
      }

      const companyIds = Array.from(byCompany.keys());
      const { data: companiesData } = await supabase
        .from("companies")
        .select("id, name, trading_name, segment, logo_url, cnpj, created_at")
        .in("id", companyIds);
      const companyById = new Map(
        (companiesData ?? []).map(
          (c) =>
            [
              c.id,
              {
                name: c.name,
                trading_name: c.trading_name ?? null,
                segment: c.segment ?? null,
                logo_url: c.logo_url ?? null,
                cnpj: c.cnpj ?? null,
                created_at: c.created_at ?? null,
              },
            ] as const,
        ),
      );

      const result: EmpresaSummary[] = [];
      for (const { engagements: engsOfCompany, companyId } of byCompany.values()) {
        const active = engsOfCompany[0]; // most recent
        const engagementIdsOfCompany = engsOfCompany.map((e) => e.id);
        const cyclesOfCompany = cycles.filter((c) =>
          engagementIdsOfCompany.includes(c.engagement_id),
        );
        const latestCycle = cyclesOfCompany[0] ?? null;
        const cInfo = companyById.get(companyId);
        const staffSet = new Set<string>();
        // Novo modelo: CS responsável vive em engagements.cs_user_id (vide
        // migration 20260522120000).
        for (const e of engsOfCompany) {
          const engCs = (e as EngagementRow & {
            cs_user_id?: string | null;
          }).cs_user_id;
          if (engCs) staffSet.add(engCs);
        }
        // Legado: preserva referências de cycles (caso a coluna no engagement
        // ainda esteja vazia em algum cliente antigo).
        for (const c of cyclesOfCompany) {
          if (c.cs_user_id) staffSet.add(c.cs_user_id);
          if (c.consultant_user_id) staffSet.add(c.consultant_user_id);
        }
        // Docs pendentes somados em todos os engagements da empresa.
        let pendingTotal = 0;
        const pendingByPilar: Partial<Record<DocPilar, number>> = {};
        for (const engId of engagementIdsOfCompany) {
          const summary = pendingDocsByEngagement.get(engId);
          if (!summary) continue;
          pendingTotal += summary.total;
          for (const [pilar, count] of Object.entries(summary.byPilar)) {
            const key = pilar as DocPilar;
            pendingByPilar[key] = (pendingByPilar[key] ?? 0) + (count ?? 0);
          }
        }
        result.push({
          company_id: companyId,
          company_name: cInfo?.name ?? null,
          company_trading_name: cInfo?.trading_name ?? null,
          company_segment: cInfo?.segment ?? null,
          company_logo_url: cInfo?.logo_url ?? null,
          company_cnpj: cInfo?.cnpj ?? null,
          total_engagements: engsOfCompany.length,
          active_engagement_id: active.id,
          active_engagement_status: active.status ?? null,
          active_cycle: latestCycle,
          current_fase: (latestCycle?.current_fase as Fase | null) ?? null,
          created_at: cInfo?.created_at ?? null,
          staff_user_ids: Array.from(staffSet),
          pilar_principal: asPilar(latestCycle?.pilar_principal),
          pilar_secundario: asPilar(latestCycle?.pilar_secundario),
          pending_docs_total: pendingTotal,
          pending_docs_by_pilar: pendingByPilar,
        });
      }
      return result.sort((a, b) =>
        (a.company_name ?? "").localeCompare(b.company_name ?? ""),
      );
    },
  });
}

export interface EmpresaDetalhe {
  company: {
    id: string;
    name: string | null;
    trading_name: string | null;
    cnpj: string | null;
    segment: string | null;
    logo_url: string | null;
    website: string | null;
    created_at: string | null;
  };
  engagements: EngagementRow[];
  cycles: CycleRow[];
  meetings: MeetingRow[];
  participants: ParticipantRow[];
  leader_contacts: LeaderContactRow[];
  /** Mapa user_id → {name,email} para todos os user_ids referenciados. */
  profiles: Map<string, { name: string | null; email: string | null }>;
}

/**
 * Detalhe de uma empresa do CORE — junta engagements/cycles/meetings/participantes
 * + lookup de profiles para nomes do dono/staff.
 */
export function useCoreEmpresa(companyId: string | undefined) {
  return useQuery({
    queryKey: ["core", "empresa", companyId] as const,
    queryFn: async (): Promise<EmpresaDetalhe | null> => {
      if (!companyId) return null;
      const [{ data: companyData }, { data: engagementsData }] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name, trading_name, cnpj, segment, logo_url, website, created_at")
          .eq("id", companyId)
          .maybeSingle(),
        coreClient
          .from("engagements")
          .select("*")
          .eq("company_id", companyId)
          .order("created_at", { ascending: false }),
      ]);
      if (!companyData) return null;
      const engagements = (engagementsData ?? []) as EngagementRow[];
      const engagementIds = engagements.map((e) => e.id);

      const [cyclesRes, meetingsRes, participantsRes, leaderContactsRes] =
        await Promise.all([
          engagementIds.length > 0
            ? coreClient
                .from("cycles")
                .select("*")
                .in("engagement_id", engagementIds)
                .order("cycle_number", { ascending: false })
            : Promise.resolve({ data: [] as CycleRow[], error: null }),
          engagementIds.length > 0
            ? coreClient
                .from("meetings")
                .select("*")
                .in("engagement_id", engagementIds)
                .order("session_date", { ascending: false })
                .order("start_time", { ascending: false })
            : Promise.resolve({ data: [] as MeetingRow[], error: null }),
          engagementIds.length > 0
            ? coreClient
                .from("engagement_participants")
                .select("*")
                .in("engagement_id", engagementIds)
            : Promise.resolve({ data: [] as ParticipantRow[], error: null }),
          engagementIds.length > 0
            ? coreClient
                .from("leader_contacts")
                .select("*")
                .in("engagement_id", engagementIds)
            : Promise.resolve({ data: [] as LeaderContactRow[], error: null }),
        ]);
      const cycles = (cyclesRes.data ?? []) as CycleRow[];
      const meetings = (meetingsRes.data ?? []) as MeetingRow[];
      const participants = (participantsRes.data ?? []) as ParticipantRow[];
      const leaderContacts = (leaderContactsRes.data ?? []) as LeaderContactRow[];

      const userIds = new Set<string>();
      for (const e of engagements) userIds.add(e.owner_user_id);
      for (const c of cycles) {
        if (c.cs_user_id) userIds.add(c.cs_user_id);
        if (c.consultant_user_id) userIds.add(c.consultant_user_id);
      }
      for (const m of meetings) {
        userIds.add(m.consultant_user_id);
        if (m.participant_user_id) userIds.add(m.participant_user_id);
      }
      for (const p of participants) userIds.add(p.user_id);

      const { data: profilesData } = userIds.size > 0
        ? await supabase
            .from("profiles")
            .select("id, full_name, email")
            .in("id", Array.from(userIds))
        : { data: [] as Array<{ id: string; full_name: string | null; email: string | null }> };

      const profiles = new Map<string, { name: string | null; email: string | null }>();
      for (const p of profilesData ?? []) {
        profiles.set(p.id, { name: p.full_name ?? null, email: p.email ?? null });
      }

      return {
        company: {
          id: companyData.id,
          name: companyData.name,
          trading_name: companyData.trading_name ?? null,
          cnpj: companyData.cnpj ?? null,
          segment: companyData.segment ?? null,
          logo_url: companyData.logo_url ?? null,
          website: companyData.website ?? null,
          created_at: companyData.created_at ?? null,
        },
        engagements,
        cycles,
        meetings,
        participants,
        leader_contacts: leaderContacts,
        profiles,
      };
    },
    enabled: !!companyId,
  });
}
