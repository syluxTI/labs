/**
 * BRL-349 — feed de notificações da equipe interna no CORE (read-model).
 *
 * Acompanhamento do cliente por notificações, escopado à carteira do staff
 * (`core.engagements.cs_user_id`, com fallback legado `core.cycles.cs_user_id`
 * e `consultant_user_id`). Diferente do Vanguard, o CORE NÃO tem uma tabela de
 * timeline (`company_timeline_events` é Vanguard-only), então os eventos são
 * derivados direto das tabelas de origem:
 *
 *   1. Reunião agendada pelo cliente  → `core.meetings` (entrevistas do
 *      dono/líder, status scheduled/confirmed).
 *   2. Documento enviado pelo cliente → `core.onboarding_documents`.
 *
 * NÃO incluímos "reunião cancelada": no CORE o cliente não tem essa opção
 * (cancelar/reagendar é exclusivo da equipe). O chat já tem sua própria
 * notificação (ponto vermelho + inbox), então não é duplicado aqui.
 *
 * Estado de lido/dispensado: `useNotificationState('core')`.
 *
 * Atualização por Realtime (migração 20260804170000): um canal escuta as duas
 * tabelas de origem e invalida este feed. O `refetchInterval` de 5 min que
 * sobrou é só rede de segurança para quando o websocket cair calado — antes
 * eram 15s, e cada tique varria `engagements.select('*')` inteiro.
 */
import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useNotificationState } from "@/hooks/useNotificationState";

export type CoreNotificationType = "reuniao_agendada" | "documento_enviado";

export interface CoreNotificationItem {
  key: string;
  type: CoreNotificationType;
  companyId: string;
  companyName: string;
  title: string;
  description?: string;
  createdAt: string;
  cta: { label: string; to: string };
}

/** Reuniões que o próprio cliente marca (dono e líderes). Quinzenais,
 *  devolutivas e consolidação são agendadas pela equipe — ficam de fora. */
const CLIENT_BOOKED_KINDS = ["entrevista_dono", "entrevista_lider"] as const;

const KIND_LABEL: Record<string, string> = {
  entrevista_dono: "Entrevista do dono",
  entrevista_lider: "Entrevista de líder",
};

function formatMeetingWhen(sessionDate: string, startTime: string | null): string {
  try {
    const dt = new Date(`${sessionDate}T${startTime ?? "00:00:00"}`);
    if (Number.isNaN(dt.getTime())) return sessionDate;
    return startTime
      ? format(dt, "dd/MM 'às' HH:mm", { locale: ptBR })
      : format(dt, "dd/MM", { locale: ptBR });
  } catch {
    return sessionDate;
  }
}

export function useCoreNotifications() {
  const { user, isStaff } = useAuthContext();
  const enabled = !!user?.id && isStaff;
  const { state, markSeen, dismiss } = useNotificationState("core", enabled);
  const qc = useQueryClient();

  // Realtime nas duas tabelas de origem do feed. RLS vale por assinante: o
  // staff só recebe evento de reunião/documento que ele já podia ler.
  useEffect(() => {
    if (!enabled || !user?.id) return;
    const invalidate = () =>
      qc.invalidateQueries({ queryKey: ["core-notifications", user.id] });
    const channel = coreClient
      .channel("core-notifications-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "core", table: "meetings" },
        invalidate,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "core", table: "onboarding_documents" },
        invalidate,
      )
      .subscribe();
    return () => {
      void coreClient.removeChannel(channel);
    };
  }, [enabled, qc, user?.id]);

  const query = useQuery({
    queryKey: ["core-notifications", user?.id],
    queryFn: async (): Promise<CoreNotificationItem[]> => {
      // 1. Carteira do staff: engagements onde ele é o CS responsável
      //    (novo modelo) + fallback legado por ciclo (cs/consultor).
      // `engagements.cs_user_id` ainda não está nos tipos gerados; vem do
      // select('*') em runtime (mesmo padrão do useCoreCarteira).
      const [engRes, cycleRes] = await Promise.all([
        coreClient.from("engagements").select("*"),
        coreClient.from("cycles").select("engagement_id, cs_user_id, consultant_user_id"),
      ]);

      const engRows = (engRes.data ?? []) as Array<{
        id: string;
        company_id: string | null;
        cs_user_id: string | null;
      }>;
      const companyByEngagement = new Map<string, string | null>(
        engRows.map((e) => [e.id, e.company_id]),
      );

      const mine = new Set<string>();
      for (const e of engRows) if (e.cs_user_id === user!.id) mine.add(e.id);
      for (const c of (cycleRes.data ?? []) as Array<{
        engagement_id: string;
        cs_user_id: string | null;
        consultant_user_id: string | null;
      }>) {
        if (c.cs_user_id === user!.id || c.consultant_user_id === user!.id) {
          mine.add(c.engagement_id);
        }
      }
      const engagementIds = [...mine];
      if (engagementIds.length === 0) return [];

      // Nomes das empresas (schema default).
      const companyIds = [
        ...new Set(
          engagementIds
            .map((id) => companyByEngagement.get(id))
            .filter((v): v is string => !!v),
        ),
      ];
      const { data: companies } = companyIds.length
        ? await supabase
            .from("companies")
            .select("id, name, trading_name")
            .in("id", companyIds)
        : { data: [] as Array<{ id: string; name: string; trading_name: string | null }> };
      const nameByCompany = new Map(
        (companies ?? []).map((c) => [c.id, c.trading_name || c.name]),
      );
      const nameOfEngagement = (engagementId: string) => {
        const cid = companyByEngagement.get(engagementId);
        return (cid && nameByCompany.get(cid)) || "Cliente";
      };

      // 2. Eventos: reuniões marcadas pelo cliente + documentos enviados.
      const [meetingsRes, docsRes] = await Promise.all([
        coreClient
          .from("meetings")
          .select("id, engagement_id, kind, title, session_date, start_time, status, created_at")
          .in("engagement_id", engagementIds)
          .in("kind", CLIENT_BOOKED_KINDS as unknown as string[])
          .in("status", ["scheduled", "confirmed"])
          .order("created_at", { ascending: false })
          .limit(100),
        coreClient
          .from("onboarding_documents")
          .select("id, engagement_id, file_name, uploaded_at")
          .in("engagement_id", engagementIds)
          .not("file_path", "is", null)
          .order("uploaded_at", { ascending: false })
          .limit(100),
      ]);

      const items: CoreNotificationItem[] = [];

      for (const m of (meetingsRes.data ?? []) as Array<{
        id: string;
        engagement_id: string;
        kind: string;
        title: string | null;
        session_date: string;
        start_time: string | null;
        created_at: string;
      }>) {
        const kindLabel = KIND_LABEL[m.kind] ?? "Reunião";
        items.push({
          key: `meeting:${m.id}`,
          type: "reuniao_agendada",
          companyId: companyByEngagement.get(m.engagement_id) ?? m.engagement_id,
          companyName: nameOfEngagement(m.engagement_id),
          title: "Cliente agendou uma reunião",
          description: `${kindLabel} · ${formatMeetingWhen(m.session_date, m.start_time)}`,
          createdAt: m.created_at,
          cta: { label: "Ver na agenda", to: "/core/agenda" },
        });
      }

      for (const d of (docsRes.data ?? []) as Array<{
        id: string;
        engagement_id: string;
        file_name: string | null;
        uploaded_at: string;
      }>) {
        items.push({
          key: `doc:${d.id}`,
          type: "documento_enviado",
          companyId: companyByEngagement.get(d.engagement_id) ?? d.engagement_id,
          companyName: nameOfEngagement(d.engagement_id),
          title: "Cliente enviou um documento",
          description: d.file_name ? `Documento: ${d.file_name}` : undefined,
          createdAt: d.uploaded_at,
          cta: {
            label: "Abrir documentos",
            to: `/core/engagements/${d.engagement_id}/imersao?view=documents`,
          },
        });
      }

      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      return items;
    },
    enabled,
    // Rede de segurança do Realtime, não o caminho principal. Ver o cabeçalho.
    refetchInterval: 300_000,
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
