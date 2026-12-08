import { useQuery } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import { coerceCargos, type Fase, type LeaderCargo } from "@/lib/core-methodology";
import type { DocPilar } from "@/lib/core-consultant-attention";
import {
  EMPTY_PENDING_DOCS,
  fetchPendingDocsByEngagement,
} from "@/hooks/core/usePendingDocReviews";

type EngagementRow = CoreDatabase["core"]["Tables"]["engagements"]["Row"];
type CycleRow = CoreDatabase["core"]["Tables"]["cycles"]["Row"];

export interface CarteiraItem {
  engagement: EngagementRow;
  company_name: string | null;
  company_trading_name: string | null;
  company_segment: string | null;
  company_logo_url: string | null;
  company_cnpj: string | null;
  owner_name: string | null;
  owner_email: string | null;
  /** Ciclo ativo (mais recente) atribuído a algum staff. */
  cycle: CycleRow | null;
  cs_name: string | null;
  consultant_name: string | null;
  /** Próxima reunião agendada/confirmada do engagement (>= hoje). */
  next_meeting_at: string | null; // ISO string ou null
  /** URL do Meet da próxima reunião (atalho "Entrar" no card). */
  next_meeting_url: string | null;
  /** Tipo da próxima reunião (ex.: entrevista_lider) — usado pra decidir
   * se o botão Entrar também redireciona pro roteiro do líder. */
  next_meeting_kind: string | null;
  /** Id do leader_contact da próxima reunião (só se kind === entrevista_lider). */
  next_meeting_leader_contact_id: string | null;
  /** Cargos do líder da próxima reunião (filtra o roteiro de Perguntas Líderes).
   * TEXT[] no DB desde 20260524000000 — vazio se ausente ou inválido. */
  next_meeting_leader_cargo: LeaderCargo[];
  /** Última reunião realizada (status completed) ou passada. */
  last_meeting_at: string | null;
  /** Docs de onboarding aguardando revisão do consultor (analysis_status
   * = 'pending'). Insumo do "Meu pipeline" por especialidade (BRL-208). */
  pending_docs_total: number;
  /** Contagem por pilar cru do slot (inclui 'financeiro'). */
  pending_docs_by_pilar: Partial<Record<DocPilar, number>>;
}

/**
 * Carteira de clientes do CORE — retorna TODOS os engagements visíveis ao
 * usuário atual (RLS filtra). O componente que consome decide o que é
 * "minha carteira" (engagements onde sou cs/consultant no ciclo ativo)
 * versus "equipe" (todos), através de tabs.
 *
 * Enriquecimento: nome da empresa, dono, CS/consultor do ciclo ativo,
 * próxima/última reunião e estado do ciclo (current_fase, cycle_number).
 */
export function useCoreCarteira() {
  const { user } = useAuthContext();

  return useQuery({
    queryKey: ["core", "carteira", user?.id] as const,
    queryFn: async (): Promise<CarteiraItem[]> => {
      if (!user) return [];

      // 1) Engagements visíveis (RLS filtra)
      const { data: engagementsData, error: engErr } = await coreClient
        .from("engagements")
        .select("*")
        .order("created_at", { ascending: false });
      if (engErr) throw engErr;
      const engagements = (engagementsData ?? []) as EngagementRow[];
      if (engagements.length === 0) return [];

      // 2) Cycles desses engagements
      const engagementIds = engagements.map((e) => e.id);
      const { data: cyclesData, error: cycErr } = await coreClient
        .from("cycles")
        .select("*")
        .in("engagement_id", engagementIds)
        .order("cycle_number", { ascending: false });
      if (cycErr) throw cycErr;
      const cycles = (cyclesData ?? []) as CycleRow[];

      // Mapa engagement_id → ciclo mais recente
      const cycleByEngagement = new Map<string, CycleRow>();
      for (const c of cycles) {
        if (!cycleByEngagement.has(c.engagement_id)) {
          cycleByEngagement.set(c.engagement_id, c);
        }
      }

      // Sem filtro por papel — devolve tudo o que o user pode ver.
      const filteredEngagements = engagements;
      if (filteredEngagements.length === 0) return [];

      // 4) Resolve nomes (companies + profiles)
      const companyIds = Array.from(
        new Set(filteredEngagements.map((e) => e.company_id)),
      );
      const userIdsToResolve = new Set<string>();
      for (const e of filteredEngagements) {
        userIdsToResolve.add(e.owner_user_id);
        // engagements.cs_user_id é o source-of-truth do CS responsável
        // (novo modelo). Não está nos tipos gerados ainda, mas vem do
        // select("*") em runtime — resolve o nome aqui pra alimentar os
        // chips de filtro e o rótulo "CS:" do card.
        const engCs = (e as EngagementRow & { cs_user_id?: string | null })
          .cs_user_id;
        if (engCs) userIdsToResolve.add(engCs);
      }
      for (const c of cycles) {
        if (c.cs_user_id) userIdsToResolve.add(c.cs_user_id);
        if (c.consultant_user_id) userIdsToResolve.add(c.consultant_user_id);
      }
      const [companiesRes, profilesRes] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name, trading_name, segment, logo_url, cnpj")
          .in("id", companyIds),
        supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", Array.from(userIdsToResolve)),
      ]);
      const companiesById = new Map(
        (companiesRes.data ?? []).map(
          (c) =>
            [
              c.id,
              {
                name: c.name,
                trading_name: c.trading_name ?? null,
                segment: c.segment ?? null,
                logo_url: c.logo_url ?? null,
                cnpj: c.cnpj ?? null,
              },
            ] as const,
        ),
      );
      const profileById = new Map(
        (profilesRes.data ?? []).map(
          (p) =>
            [p.id, { name: p.full_name ?? null, email: p.email ?? null }] as const,
        ),
      );

      // 5) Próxima + última reunião por engagement
      const today = new Date().toISOString().slice(0, 10);
      const engIds = filteredEngagements.map((e) => e.id);
      const [nextRes, lastRes, pendingDocsByEngagement] = await Promise.all([
        coreClient
          .from("meetings")
          .select(
            "engagement_id, session_date, start_time, meeting_url, kind, leader_contact_id",
          )
          .in("engagement_id", engIds)
          .gte("session_date", today)
          .in("status", ["scheduled", "confirmed"])
          .order("session_date", { ascending: true })
          .order("start_time", { ascending: true }),
        coreClient
          .from("meetings")
          .select("engagement_id, session_date, start_time")
          .in("engagement_id", engIds)
          .lt("session_date", today)
          .order("session_date", { ascending: false })
          .order("start_time", { ascending: false }),
        fetchPendingDocsByEngagement(engIds),
      ]);
      const nextByEngagement = new Map<string, string>();
      const nextUrlByEngagement = new Map<string, string | null>();
      const nextKindByEngagement = new Map<string, string | null>();
      const nextLeaderIdByEngagement = new Map<string, string | null>();
      for (const m of (nextRes.data ?? []) as Array<{
        engagement_id: string;
        session_date: string;
        start_time: string;
        meeting_url: string | null;
        kind: string | null;
        leader_contact_id: string | null;
      }>) {
        if (!nextByEngagement.has(m.engagement_id)) {
          nextByEngagement.set(
            m.engagement_id,
            `${m.session_date}T${m.start_time}`,
          );
          nextUrlByEngagement.set(m.engagement_id, m.meeting_url ?? null);
          nextKindByEngagement.set(m.engagement_id, m.kind ?? null);
          nextLeaderIdByEngagement.set(
            m.engagement_id,
            m.leader_contact_id ?? null,
          );
        }
      }

      // Resolve cargo de cada leader_contact da próxima reunião (só para
      // entrevista_lider). Lookup em batch — uma query só.
      const nextLeaderIds = Array.from(
        new Set(
          Array.from(nextLeaderIdByEngagement.values()).filter(
            (v): v is string => !!v,
          ),
        ),
      );
      const leaderCargoById = new Map<string, LeaderCargo[]>();
      if (nextLeaderIds.length > 0) {
        const { data: leaderRows } = await coreClient
          .from("leader_contacts")
          .select("id, cargo")
          .in("id", nextLeaderIds);
        for (const row of leaderRows ?? []) {
          leaderCargoById.set(row.id, coerceCargos(row.cargo));
        }
      }
      const lastByEngagement = new Map<string, string>();
      for (const m of (lastRes.data ?? []) as Array<{
        engagement_id: string;
        session_date: string;
        start_time: string;
      }>) {
        if (!lastByEngagement.has(m.engagement_id)) {
          lastByEngagement.set(
            m.engagement_id,
            `${m.session_date}T${m.start_time}`,
          );
        }
      }

      // 6) Montar resultado
      return filteredEngagements.map<CarteiraItem>((e) => {
        const cycle = cycleByEngagement.get(e.id) ?? null;
        const owner = profileById.get(e.owner_user_id);
        // CS responsável: engagement.cs_user_id (source-of-truth) com
        // fallback pro cycle.cs_user_id em dados legados.
        const engCs = (e as EngagementRow & { cs_user_id?: string | null })
          .cs_user_id;
        const csUserId = engCs ?? cycle?.cs_user_id ?? null;
        const cs = csUserId ? profileById.get(csUserId) : undefined;
        const consultant = cycle?.consultant_user_id
          ? profileById.get(cycle.consultant_user_id)
          : undefined;
        const company = companiesById.get(e.company_id);
        return {
          engagement: e,
          company_name: company?.name ?? null,
          company_trading_name: company?.trading_name ?? null,
          company_segment: company?.segment ?? null,
          company_logo_url: company?.logo_url ?? null,
          company_cnpj: company?.cnpj ?? null,
          owner_name: owner?.name ?? null,
          owner_email: owner?.email ?? null,
          cycle,
          cs_name: cs?.name ?? null,
          consultant_name: consultant?.name ?? null,
          next_meeting_at: nextByEngagement.get(e.id) ?? null,
          next_meeting_url: nextUrlByEngagement.get(e.id) ?? null,
          next_meeting_kind: nextKindByEngagement.get(e.id) ?? null,
          next_meeting_leader_contact_id: nextLeaderIdByEngagement.get(e.id) ?? null,
          next_meeting_leader_cargo: (() => {
            const lid = nextLeaderIdByEngagement.get(e.id);
            return lid ? leaderCargoById.get(lid) ?? [] : [];
          })(),
          last_meeting_at: lastByEngagement.get(e.id) ?? null,
          pending_docs_total: (pendingDocsByEngagement.get(e.id) ?? EMPTY_PENDING_DOCS)
            .total,
          pending_docs_by_pilar: (pendingDocsByEngagement.get(e.id) ?? EMPTY_PENDING_DOCS)
            .byPilar,
        };
      });
    },
    enabled: !!user,
  });
}

/** Map of `current_fase` value to display label — reusa `core-methodology`. */
export type CarteiraFaseFilter = "all" | Fase;
