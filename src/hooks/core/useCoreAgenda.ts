import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";
import { useToast } from "@/hooks/use-toast";
import type { CoreMeeting } from "@/hooks/core/useCoreMeetings";
import { coerceCargos, type LeaderCargo } from "@/lib/core-methodology";

/**
 * Linha de reunião enriquecida que a tela /core/agenda usa: junta os dados
 * de `core.meetings` com o nome da empresa do engagement + nomes/emails do
 * consultor e do participante. Faz queries separadas porque atravessam
 * schemas (`shared.companies`, `shared.profiles`) — pattern já usado em
 * `useEngagements.ts`.
 */
export interface AgendaMeeting extends CoreMeeting {
  company_name: string | null;
  consultant_name: string | null;
  consultant_email: string | null;
  consultant_avatar_url: string | null;
  participant_name: string | null;
  participant_email: string | null;
  /** Para entrevista_lider em duas etapas (sem auth user) — pega de leader_contacts. */
  leader_contact_name: string | null;
  leader_contact_email: string | null;
  /** Cargo do contato — TEXT[] no DB (migration 20260524000000). Vetor de
   * áreas; vazio quando o dono não informou ou todos os valores não batem
   * com `LEADER_CARGOS`. */
  leader_contact_cargo: LeaderCargo[];
}

interface AgendaFilters {
  fromDate: string;  // YYYY-MM-DD
  untilDate: string; // YYYY-MM-DD inclusive
  /** Quando NULL = mostra todas; quando string = filtra por consultor. */
  consultantId?: string | null;
}

const agendaKey = (filters: AgendaFilters) =>
  ["core", "agenda", filters.fromDate, filters.untilDate, filters.consultantId ?? "all"] as const;

/**
 * Lista reuniões do CORE no intervalo [fromDate, untilDate] inclusive,
 * opcionalmente filtrado por `consultant_user_id`. Enriquece cada row com
 * nome da empresa + nomes/emails de consultor e participante para a UI
 * de agenda renderizar tudo num só ciclo.
 */
export function useCoreAgendaMeetings(filters: AgendaFilters) {
  return useQuery({
    queryKey: agendaKey(filters),
    queryFn: async (): Promise<AgendaMeeting[]> => {
      let q = coreClient
        .from("meetings")
        .select("*")
        .gte("session_date", filters.fromDate)
        .lte("session_date", filters.untilDate)
        .order("session_date", { ascending: true })
        .order("start_time", { ascending: true });

      // Filtro "Meu calendário" (ou colega específico): inclui meetings
      // onde o user é host (`consultant_user_id`) OU é staff vinculado
      // a algum ciclo do engagement (`cycles.cs_user_id` /
      // `consultant_user_id`). Isso cobre o caso onde a meeting foi
      // hospedada por outro CS (pool), mas o consultor está vinculado
      // ao cliente.
      if (filters.consultantId) {
        const { data: linkedCycles } = await coreClient
          .from("cycles")
          .select("engagement_id")
          .or(
            `cs_user_id.eq.${filters.consultantId},consultant_user_id.eq.${filters.consultantId}`,
          );
        const linkedEngagementIds = Array.from(
          new Set((linkedCycles ?? []).map((c) => c.engagement_id)),
        );
        if (linkedEngagementIds.length > 0) {
          q = q.or(
            `consultant_user_id.eq.${filters.consultantId},engagement_id.in.(${linkedEngagementIds.join(",")})`,
          );
        } else {
          q = q.eq("consultant_user_id", filters.consultantId);
        }
      }

      const { data: meetings, error } = await q;
      if (error) throw error;
      const rows = (meetings ?? []) as CoreMeeting[];
      if (rows.length === 0) return [];
      return enrichAgendaMeetings(rows);
    },
  });
}

/**
 * Enriquece rows cruas de `core.meetings` com empresa, consultor,
 * participante e contato de líder (batch cross-schema). Compartilhado entre
 * a agenda e o gate de desativação de staff.
 */
async function enrichAgendaMeetings(rows: CoreMeeting[]): Promise<AgendaMeeting[]> {
      // Pre-fetch companies + profiles + leader_contacts em batch
      const engagementIds = Array.from(new Set(rows.map((r) => r.engagement_id)));
      const consultantIds = Array.from(
        new Set(rows.map((r) => r.consultant_user_id).filter(Boolean)),
      );
      const participantIds = Array.from(
        new Set(rows.map((r) => r.participant_user_id).filter((v): v is string => !!v)),
      );
      const leaderContactIds = Array.from(
        new Set(rows.map((r) => r.leader_contact_id).filter((v): v is string => !!v)),
      );

      const [engagementsRes, profilesRes, contactsRes] = await Promise.all([
        coreClient
          .from("engagements")
          .select("id, company_id")
          .in("id", engagementIds),
        supabase
          .from("profiles")
          .select("id, full_name, email, avatar_url")
          .in("id", Array.from(new Set([...consultantIds, ...participantIds]))),
        leaderContactIds.length > 0
          ? coreClient
              .from("leader_contacts")
              .select("id, full_name, email, cargo")
              .in("id", leaderContactIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const companyIds = Array.from(
        new Set(
          (engagementsRes.data ?? [])
            .map((e) => e.company_id)
            .filter((v): v is string => !!v),
        ),
      );
      const companiesRes = companyIds.length > 0
        ? await supabase.from("companies").select("id, name").in("id", companyIds)
        : { data: [] as Array<{ id: string; name: string }>, error: null };

      const companyById = new Map(
        (companiesRes.data ?? []).map((c) => [c.id, c.name] as const),
      );
      const companyByEngagement = new Map(
        (engagementsRes.data ?? []).map(
          (e) => [e.id, e.company_id ? companyById.get(e.company_id) ?? null : null] as const,
        ),
      );
      const profileById = new Map(
        (profilesRes.data ?? []).map(
          (p) =>
            [
              p.id,
              {
                name: p.full_name ?? null,
                email: p.email ?? null,
                avatar_url: p.avatar_url ?? null,
              },
            ] as const,
        ),
      );
      const contactById = new Map(
        (contactsRes.data ?? []).map(
          (c) => [
            c.id,
            {
              name: c.full_name ?? null,
              email: c.email ?? null,
              // `c.cargo` é TEXT[] desde 20260524000000 (pode vir string legada
              // ou null). `coerceCargos` normaliza no map de retorno (linha
              // 179) — aqui só repassa cru.
              cargo: c.cargo,
            },
          ] as const,
        ),
      );

      return rows.map((r) => {
        const cons = profileById.get(r.consultant_user_id) ?? null;
        const part = r.participant_user_id
          ? profileById.get(r.participant_user_id) ?? null
          : null;
        const contact = r.leader_contact_id ? contactById.get(r.leader_contact_id) ?? null : null;
        return {
          ...r,
          company_name: companyByEngagement.get(r.engagement_id) ?? null,
          consultant_name: cons?.name ?? null,
          consultant_email: cons?.email ?? null,
          consultant_avatar_url: cons?.avatar_url ?? null,
          participant_name: part?.name ?? null,
          participant_email: part?.email ?? null,
          leader_contact_name: contact?.name ?? null,
          leader_contact_email: contact?.email ?? null,
          leader_contact_cargo: coerceCargos(contact?.cargo),
        };
      });
}

export const staffUpcomingMeetingsKey = (staffId: string | null) =>
  ["core", "staff-upcoming-meetings", staffId ?? "none"] as const;

/**
 * Reuniões futuras (scheduled/confirmed, de hoje em diante) em que o staff
 * é o host (`consultant_user_id`). Alimenta o gate de desativação no CORE:
 * enquanto houver linhas aqui, o staff não pode ser desativado — cada
 * reunião precisa ser transferida manualmente antes.
 */
export function useStaffUpcomingMeetings(staffId: string | null, enabled = true) {
  return useQuery({
    queryKey: staffUpcomingMeetingsKey(staffId),
    queryFn: async (): Promise<AgendaMeeting[]> => {
      const now = new Date();
      const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("-");
      const { data, error } = await coreClient
        .from("meetings")
        .select("*")
        .eq("consultant_user_id", staffId!)
        .in("status", ["scheduled", "confirmed"])
        .gte("session_date", today)
        .order("session_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw error;
      const rows = (data ?? []) as CoreMeeting[];
      if (rows.length === 0) return [];
      return enrichAgendaMeetings(rows);
    },
    enabled: enabled && !!staffId,
  });
}

/**
 * Mutation para reagendar uma reunião. Invoca a edge function
 * `core-reschedule-meeting` que cria o evento GCal novo, atualiza a row
 * em `core.meetings` e best-effort cancela o evento antigo.
 */
export function useRescheduleCoreMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: {
      meeting_id: string;
      new_date: string;
      new_start: string;
      new_end: string;
      new_consultant_user_id?: string;
    }) => {
      const { data, error } = await invokeEdgeFunction(
        "core-reschedule-meeting",
        payload,
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({ queryKey: ["core", "meeting"] });
      toast({
        title: "Reunião reagendada",
        description: "Novo evento criado no Google Calendar.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao reagendar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Mutation para transferir uma reunião para outro host (sem mexer em
 * data/horário). Invoca `core-transfer-meeting`, que troca a convidada no
 * evento GCal e o `consultant_user_id` na row — o link do Meet e o
 * `meeting_code` NÃO mudam, então a transcrição continua funcionando.
 */
export function useTransferCoreMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: {
      meeting_id: string;
      new_consultant_user_id: string;
    }) => {
      const { data, error } = await invokeEdgeFunction(
        "core-transfer-meeting",
        payload,
      );
      if (error) throw error;
      if ((data as { error?: string })?.error) {
        throw new Error((data as { error: string }).error);
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({ queryKey: ["core", "meeting"] });
      qc.invalidateQueries({ queryKey: ["core", "staff-upcoming-meetings"] });
      toast({
        title: "Reunião transferida",
        description:
          "O novo host recebeu o convite no Google Agenda. O link do Meet não mudou.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao transferir",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Mutation para EXCLUIR uma reunião de vez: cancela o evento no Google
 * Calendar e apaga a row de `core.meetings`.
 *
 * São dois passos e a ordem importa. Primeiro a edge function
 * `core-delete-meeting`, que é quem tem o token do Workspace para apagar o
 * evento (e avisar os convidados, `sendUpdates=all`); só depois o DELETE na
 * tabela. Se o passo do Google falhar, a row CONTINUA — apagar antes deixaria
 * um evento órfão na agenda dos participantes sem nada no banco apontando para
 * ele, e ninguém mais conseguiria cancelá-lo pela plataforma.
 *
 * O DELETE vai pelo PostgREST mesmo: a policy `core.meetings: staff full
 * access` é FOR ALL, então CS, consultor e admin apagam; cliente e líder não.
 * As duas FKs que apontam para cá (`artifacts.source_meeting_id` e
 * `booking_tokens.consumed_meeting_id`) são ON DELETE SET NULL — a ata e a
 * transcrição já geradas sobrevivem, só perdem o vínculo com a reunião.
 *
 * Diferente de `core-delete-meeting` sozinho (que é o "cancelar": deixa a row
 * com status='cancelled' e a reunião segue na agenda, em "Aguardando
 * reagendamento", justamente para ser remarcada). Aqui a reunião some.
 */
export function useDeleteCoreMeeting() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { data, error } = await invokeEdgeFunction(
        "core-delete-meeting",
        { meeting_id: meetingId },
      );
      if (error) throw error;
      if ((data as { error?: string })?.error) {
        throw new Error((data as { error: string }).error);
      }

      const { error: deleteError } = await coreClient
        .from("meetings")
        .delete()
        .eq("id", meetingId);
      // O evento do Google já foi cancelado neste ponto. A row ficou com
      // status='cancelled' (a função faz isso), então a reunião continua
      // visível e o admin pode tentar de novo — não vira um fantasma.
      if (deleteError) throw deleteError;
      return meetingId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "agenda"] });
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({ queryKey: ["core", "meeting"] });
      qc.invalidateQueries({ queryKey: ["core", "staff-upcoming-meetings"] });
      toast({
        title: "Reunião excluída",
        description: "O evento foi cancelado no Google Agenda.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao excluir",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Lista de emails CS whitelisted que têm Google Calendar integrado no CORE.
 * Fonte de verdade vive em `core-list-cs-calendar-events` (server-side).
 * O front usa essa lista só pra decidir se mostra o botão "Conectar Google
 * Agenda" — qualquer staff pode VER eventos das contas conectadas, mas só
 * essas 3 contas têm a leitura de GCal habilitada.
 */
export const CORE_GCAL_WHITELIST_EMAILS = [
  "rafaelamaria@brleducacao.com.br",
  "kamilabuani@brleducacao.com.br",
  "julianoalves@brleducacao.com.br",
] as const;

/**
 * Evento normalizado vindo de `core-list-cs-calendar-events`.
 */
export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description: string | null;
  start: string; // ISO — datetime ou date (all_day)
  end: string;
  all_day: boolean;
  html_link: string | null;
  status: string;
}

export interface CsCalendarUserBucket {
  user_id: string;
  email: string;
  full_name: string | null;
  connected: boolean;
  events: GoogleCalendarEvent[];
}

interface GcalQueryParams {
  fromIso: string;
  toIso: string;
  /** Filtrar para um subset de usuários; omitido = todos os conectados. */
  userIds?: string[] | null;
  /** Papéis cujos calendários buscar; omitido = ["cs"] (agenda do CORE). A
   *  agenda do Vanguard passa ["consultant"]. */
  roles?: string[];
  /** Habilita/desabilita a chamada (ex.: desligar se nenhum filtro relevante). */
  enabled?: boolean;
}

/**
 * Busca eventos do Google Agenda das contas CS whitelisted no intervalo
 * `[fromIso, toIso]`. Cache de 5min — agenda raramente muda dentro do mês.
 * Não chama se `enabled === false` (útil quando o filtro CS é um usuário
 * fora da whitelist — não há GCal pra mostrar).
 */
export function useCsGoogleCalendarEvents(params: GcalQueryParams) {
  return useQuery({
    queryKey: [
      "core",
      "agenda",
      "gcal",
      params.fromIso,
      params.toIso,
      params.userIds && params.userIds.length > 0
        ? params.userIds.join(",")
        : "all",
      params.roles && params.roles.length > 0 ? params.roles.join(",") : "cs",
    ] as const,
    queryFn: async (): Promise<CsCalendarUserBucket[]> => {
      const { data, error } = await invokeEdgeFunction(
        "core-list-cs-calendar-events",
        {
          from_iso: params.fromIso,
          to_iso: params.toIso,
          user_ids: params.userIds && params.userIds.length > 0 ? params.userIds : undefined,
          roles: params.roles && params.roles.length > 0 ? params.roles : undefined,
        },
      );
      if (error) throw error;
      if ((data as { error?: string })?.error) {
        throw new Error((data as { error: string }).error);
      }
      return ((data as { users?: CsCalendarUserBucket[] })?.users ?? []);
    },
    staleTime: 5 * 60 * 1000, // 5 min — agenda raramente muda dentro do mês
    enabled: params.enabled !== false,
  });
}

/**
 * Slot disponível no pool CS, retornado por `core-get-cs-availability`.
 * Shape vem de `_shared/cs-pool.ts:DedupedSlot`.
 */
export interface CoreCsAvailabilitySlot {
  available_date: string; // YYYY-MM-DD
  start_time: string;     // HH:MM:SS
  end_time: string;       // HH:MM:SS
}

/**
 * Busca slots livres para os próximos N dias. A edge function aceita até 60
 * dias; agenda default é 21.
 *
 * `hostUserId` escolhe QUAL agenda é consultada:
 *   - setado → a agenda daquela pessoa (`compute_host_availability` + GCal
 *     dela). É o que a tela de reagendamento usa para as reuniões que
 *     mantêm o host original (entrevista de líder, quinzenal, devolutiva…).
 *   - ausente → o pool de consultoras da entrevista do dono, que é quem
 *     pode receber a reunião depois da redistribuição por carga.
 *
 * Passar a agenda errada aqui não dá erro visível: a tela simplesmente
 * oferece os horários de outra pessoa. Por isso o `enabled` — quem depende
 * do host precisa segurar a query até saber quem ele é, em vez de buscar o
 * pool por engano enquanto a reunião carrega.
 */
export function useCsAvailability(
  days = 21,
  opts: { hostUserId?: string | null; enabled?: boolean } = {},
) {
  const { hostUserId = null, enabled = true } = opts;
  return useQuery({
    queryKey: [
      "core",
      "agenda",
      "cs-availability",
      days,
      hostUserId ?? "pool",
    ] as const,
    queryFn: async (): Promise<CoreCsAvailabilitySlot[]> => {
      const { data, error } = await invokeEdgeFunction(
        "core-get-cs-availability",
        hostUserId ? { days, host_user_id: hostUserId } : { days },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return (data?.slots ?? []) as CoreCsAvailabilitySlot[];
    },
    enabled,
  });
}
