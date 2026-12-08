import { useQuery } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import type { CoreDatabase } from "@/integrations/supabase/core-types";

type EngagementRow = CoreDatabase["core"]["Tables"]["engagements"]["Row"];
type CycleRow = CoreDatabase["core"]["Tables"]["cycles"]["Row"];
type MeetingRow = CoreDatabase["core"]["Tables"]["meetings"]["Row"];
type ParticipantRow =
  CoreDatabase["core"]["Tables"]["engagement_participants"]["Row"];
type LeaderContactRow =
  CoreDatabase["core"]["Tables"]["leader_contacts"]["Row"];

export interface CoreClienteDetalhe {
  engagement: EngagementRow;
  company: {
    id: string;
    name: string | null;
    trading_name: string | null;
    segment: string | null;
    logo_url: string | null;
    cnpj: string | null;
    website: string | null;
  } | null;
  cycles: CycleRow[];
  active_cycle: CycleRow | null;
  meetings: MeetingRow[];
  participants: ParticipantRow[];
  leader_contacts: LeaderContactRow[];
  /** Mapa user_id → {name, email, phone} pra resolver nomes dos
   * dono/cs/consultor/participantes em uma única lookup. */
  profiles: Map<
    string,
    { name: string | null; email: string | null; phone: string | null }
  >;
}

/**
 * Detalhe de um engagement do CORE pra exibir no painel lateral
 * (`CoreClientePanel`). Junta `core.engagements` + `core.cycles` +
 * `core.meetings` + `core.engagement_participants` + `core.leader_contacts`
 * com cross-schema lookup em `shared.companies` e `shared.profiles`.
 *
 * Padrão idêntico ao `useCoreEmpresa` mas escopado por engagement em vez
 * de company.
 */
export function useCoreClienteDetalhe(engagementId: string | null | undefined) {
  return useQuery({
    queryKey: ["core", "cliente-detalhe", engagementId] as const,
    queryFn: async (): Promise<CoreClienteDetalhe | null> => {
      if (!engagementId) return null;

      const { data: engagementData, error: engErr } = await coreClient
        .from("engagements")
        .select("*")
        .eq("id", engagementId)
        .maybeSingle();
      if (engErr) throw engErr;
      if (!engagementData) return null;
      const engagement = engagementData as EngagementRow;

      // Para o escopo do engagement, todas as queries usam engagement_id direto.
      const [cyclesRes, meetingsRes, participantsRes, leaderContactsRes, companyRes] =
        await Promise.all([
          coreClient
            .from("cycles")
            .select("*")
            .eq("engagement_id", engagementId)
            .order("cycle_number", { ascending: false }),
          coreClient
            .from("meetings")
            .select("*")
            .eq("engagement_id", engagementId)
            .order("session_date", { ascending: false })
            .order("start_time", { ascending: false }),
          coreClient
            .from("engagement_participants")
            .select("*")
            .eq("engagement_id", engagementId),
          coreClient
            .from("leader_contacts")
            .select("*")
            .eq("engagement_id", engagementId),
          supabase
            .from("companies")
            .select("id, name, trading_name, segment, logo_url, cnpj, website")
            .eq("id", engagement.company_id)
            .maybeSingle(),
        ]);

      const cycles = (cyclesRes.data ?? []) as CycleRow[];
      const meetings = (meetingsRes.data ?? []) as MeetingRow[];
      const participants = (participantsRes.data ?? []) as ParticipantRow[];
      const leaderContacts = (leaderContactsRes.data ?? []) as LeaderContactRow[];
      const activeCycle = cycles[0] ?? null;
      const company = companyRes.data
        ? {
            id: companyRes.data.id,
            name: companyRes.data.name ?? null,
            trading_name: companyRes.data.trading_name ?? null,
            segment: companyRes.data.segment ?? null,
            logo_url: companyRes.data.logo_url ?? null,
            cnpj: companyRes.data.cnpj ?? null,
            website: companyRes.data.website ?? null,
          }
        : null;

      // Resolver profiles em batch (owner + CS responsável + participants
      // + meeting hosts). CS responsável vive em engagement.cs_user_id (novo
      // modelo) com fallback pra cycle.cs_user_id (dados legados).
      const userIds = new Set<string>();
      userIds.add(engagement.owner_user_id);
      const engCsId = (engagement as EngagementRow & {
        cs_user_id?: string | null;
      }).cs_user_id;
      if (engCsId) userIds.add(engCsId);
      for (const c of cycles) {
        if (c.cs_user_id) userIds.add(c.cs_user_id);
        if (c.consultant_user_id) userIds.add(c.consultant_user_id);
      }
      for (const p of participants) userIds.add(p.user_id);
      for (const m of meetings) {
        userIds.add(m.consultant_user_id);
        if (m.participant_user_id) userIds.add(m.participant_user_id);
      }

      const { data: profilesData } = userIds.size > 0
        ? await supabase
            .from("profiles")
            .select("id, full_name, email, phone")
            .in("id", Array.from(userIds))
        : { data: [] as Array<{ id: string; full_name: string | null; email: string | null; phone: string | null }> };

      const profiles = new Map<
        string,
        { name: string | null; email: string | null; phone: string | null }
      >();
      for (const p of profilesData ?? []) {
        profiles.set(p.id, {
          name: p.full_name ?? null,
          email: p.email ?? null,
          phone: p.phone ?? null,
        });
      }

      return {
        engagement,
        company,
        cycles,
        active_cycle: activeCycle,
        meetings,
        participants,
        leader_contacts: leaderContacts,
        profiles,
      };
    },
    enabled: !!engagementId,
  });
}
