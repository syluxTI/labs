/**
 * BRL-349 — feed de notificações do CS (read-model).
 *
 * Agrega, em runtime e escopado às empresas da pessoa (carteira + marcado no
 * chat), os eventos que o CS/consultor precisa acompanhar — menos o chat, que
 * é da equipe: mensagem não lida de qualquer cliente vira card. NÃO há tabela de
 * notificações: 3 dos 4 eventos pedidos são transições de `journey_status`
 * já logadas em `company_timeline_events` (trigger). Somamos chat, evidência
 * de KR e NPS. Estado de "lido/dispensado" vem de `useNotificationState`.
 *
 * Sem Realtime — polling 15s.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useNotificationState } from "@/hooks/useNotificationState";

export type CsNotificationType =
  | "devolutiva_aprovada"
  | "insight360"
  | "reuniao_marcada"
  | "nova_mensagem"
  | "cliente_parado"
  | "kr_evidencia"
  | "nps"
  | "risco_churn"
  | "kr_agendar";

export interface CsNotificationItem {
  key: string;
  type: CsNotificationType;
  companyId: string;
  companyName: string;
  title: string;
  description?: string;
  createdAt: string;
  cta: { label: string; to: string; state?: { companyId: string } };
}

const STALE_DAYS = 3;

/** Mapeia uma transição de journey_status num tipo de notificação do CS. */
export function mapJourneyStatus(
  newStatus: string | undefined,
): { type: CsNotificationType; title: string } | null {
  if (!newStatus) return null;
  if (newStatus === "devolutiva_completed" || newStatus === "action_plan_kr1_doing")
    return { type: "devolutiva_aprovada", title: "Devolutiva liberada — avise o cliente" };
  if (newStatus === "responding_devolutiva")
    return { type: "insight360", title: "Cliente concluiu o Insight 360" };
  if (
    newStatus === "devolutiva_scheduled" ||
    newStatus === "final_meeting_scheduled" ||
    /^meeting_kr\d+_scheduled$/.test(newStatus)
  )
    return { type: "reuniao_marcada", title: "Cliente marcou uma reunião" };
  if (newStatus === "churn_risk")
    return { type: "risco_churn", title: "Risco de churn — acompanhe o cliente" };
  if (
    newStatus === "final_meeting_pending_schedule" ||
    /^meeting_kr\d+_pending_schedule$/.test(newStatus)
  )
    return { type: "kr_agendar", title: "Janela de KR vencida — cliente precisa agendar" };
  return null;
}

interface TimelineRow {
  id: string;
  company_id: string;
  metadata: { new_status?: string } | null;
  created_at: string;
}

export function useCsNotifications() {
  const { user, isCS, isConsultant, isAdmin } = useAuthContext();
  const isInternal = isCS || isConsultant || isAdmin;
  const enabled = !!user?.id && isInternal;
  const { state, markSeen, dismiss } = useNotificationState("vanguard", isInternal);

  const query = useQuery({
    queryKey: ["cs-notifications", user?.id],
    queryFn: async (): Promise<CsNotificationItem[]> => {
      // Empresas que este staff acompanha no Vanguard — mesmo escopo do inbox:
      // membro da equipe (qualquer papel: CS, consultor…) OU marcado no chat
      // (chat_participants ativo). Assim o consultor vê as notificações das
      // empresas dele, não só o CS.
      const [teamRes, partRes] = await Promise.all([
        supabase
          .from("company_team_members")
          .select("company_id")
          .eq("user_id", user!.id),
        supabase
          .from("chat_participants")
          .select("company_id")
          .eq("user_id", user!.id)
          .eq("product", "vanguard")
          .is("left_at", null),
      ]);
      const companyIds = [
        ...new Set(
          [...(teamRes.data ?? []), ...(partRes.data ?? [])]
            .map((r) => r.company_id)
            .filter(Boolean),
        ),
      ] as string[];

      // O chat é da equipe: a mensagem não lida de QUALQUER cliente vira card,
      // não só a da carteira. Os outros eventos seguem escopados às minhas.
      const unreadMsgs = await supabase
        .from("chat_messages")
        .select("company_id, content, created_at")
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .eq("is_read", false)
        .order("created_at", { ascending: false });
      const chatCompanyIds = [...new Set((unreadMsgs.data ?? []).map((m) => m.company_id))];
      if (companyIds.length === 0 && chatCompanyIds.length === 0) return [];

      const { data: companies } = await supabase
        .from("companies")
        .select("id, name, trading_name")
        .in("id", [...new Set([...companyIds, ...chatCompanyIds])]);
      const nameById = new Map(
        (companies ?? []).map((c) => [c.id, c.trading_name || c.name]),
      );
      const nameOf = (id: string) => nameById.get(id) || "Cliente";

      const [timeline, krEvidence, nps] = await Promise.all([
        supabase
          .from("company_timeline_events")
          .select("id, company_id, metadata, created_at")
          .in("company_id", companyIds)
          .eq("event_type", "journey_status_change")
          .order("created_at", { ascending: false })
          .limit(150),
        supabase
          .schema("vanguard")
          .from("kr_evidence_review" as any)
          .select("id, company_id, kr_number, evidence_status, evidence_submitted_at")
          .in("company_id", companyIds)
          .eq("evidence_status", "submitted"),
        supabase
          .from("nps_surveys" as any)
          .select("id, company_id, program_indication, created_at")
          .in("company_id", companyIds)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      const items: CsNotificationItem[] = [];

      // 1. Transições de journey.
      for (const row of (timeline.data ?? []) as TimelineRow[]) {
        const mapped = mapJourneyStatus(row.metadata?.new_status);
        if (!mapped) continue;
        items.push({
          key: `timeline:${row.id}`,
          type: mapped.type,
          companyId: row.company_id,
          companyName: nameOf(row.company_id),
          title: mapped.title,
          createdAt: row.created_at,
          cta:
            mapped.type === "reuniao_marcada" || mapped.type === "kr_agendar"
              ? { label: "Ver agenda", to: "/vanguard/agenda" }
              : { label: "Abrir empresa", to: "/vanguard/empresas" },
        });
      }

      // 2. Chat: 1 card por empresa com mensagem de cliente não-lida. Se a mais
      //    antiga já passou de STALE_DAYS, escala pra "cliente aguardando".
      const byCompany = new Map<
        string,
        { latest: string; oldest: string; content: string | null }
      >();
      for (const m of unreadMsgs.data ?? []) {
        const cur = byCompany.get(m.company_id);
        if (!cur) {
          byCompany.set(m.company_id, { latest: m.created_at, oldest: m.created_at, content: m.content });
        } else {
          if (m.created_at > cur.latest) cur.latest = m.created_at;
          if (m.created_at < cur.oldest) cur.oldest = m.created_at;
        }
      }
      const staleMs = STALE_DAYS * 24 * 60 * 60 * 1000;
      for (const [companyId, info] of byCompany) {
        const oldestAgeMs = Date.now() - new Date(info.oldest).getTime();
        const stale = oldestAgeMs > staleMs;
        const days = Math.floor(oldestAgeMs / (24 * 60 * 60 * 1000));
        items.push({
          key: `chat:${companyId}:${info.latest}`,
          type: stale ? "cliente_parado" : "nova_mensagem",
          companyId,
          companyName: nameOf(companyId),
          title: stale
            ? `Cliente aguardando resposta há ${days} dia${days > 1 ? "s" : ""}`
            : "Nova mensagem no chat",
          description: info.content
            ? info.content.length > 90
              ? `${info.content.slice(0, 90)}…`
              : info.content
            : undefined,
          createdAt: info.latest,
          cta: { label: "Responder", to: "/vanguard/inbox", state: { companyId } },
        });
      }

      // 3. Evidência de KR submetida.
      for (const row of (krEvidence.data ?? []) as Array<{
        id: string;
        company_id: string;
        kr_number: number;
        evidence_submitted_at: string | null;
      }>) {
        items.push({
          key: `krev:${row.id}`,
          type: "kr_evidencia",
          companyId: row.company_id,
          companyName: nameOf(row.company_id),
          title: `Evidência do KR${row.kr_number} para revisar`,
          createdAt: row.evidence_submitted_at ?? new Date().toISOString(),
          cta: { label: "Revisar", to: "/vanguard/empresas" },
        });
      }

      // 4. NPS respondido.
      for (const row of (nps.data ?? []) as Array<{
        id: string;
        company_id: string;
        program_indication: number | null;
        created_at: string;
      }>) {
        items.push({
          key: `nps:${row.id}`,
          type: "nps",
          companyId: row.company_id,
          companyName: nameOf(row.company_id),
          title:
            row.program_indication != null
              ? `NPS respondido (nota ${row.program_indication})`
              : "NPS respondido",
          createdAt: row.created_at,
          cta: { label: "Ver NPS", to: "/vanguard/nps" },
        });
      }

      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      return items;
    },
    enabled,
    refetchInterval: 15_000,
  });

  const dismissed = useMemo(
    () => new Set(state?.dismissed_keys ?? []),
    [state?.dismissed_keys],
  );
  const lastSeen = state?.last_seen_at ?? "1970-01-01T00:00:00Z";

  const items = useMemo(
    () => (query.data ?? []).filter((i) => !dismissed.has(i.key)),
    [query.data, dismissed],
  );
  const unreadCount = useMemo(
    () => items.filter((i) => i.createdAt > lastSeen).length,
    [items, lastSeen],
  );

  return {
    items,
    unreadCount,
    lastSeen,
    isLoading: query.isLoading,
    markSeen,
    dismiss,
  };
}
