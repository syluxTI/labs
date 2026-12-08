import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { isNetworkError } from "@/match-app/lib/errors";
import {
  contarSemResposta,
  type MatchEvento,
  type RespostaEvento,
} from "@/match-app/lib/eventos";

// Eventos do BRL Match (migration 20261126120000_match_eventos):
// - quem usa o Match lê match.events e responde por match.responder_evento;
// - o admin grava match.events e lê as respostas por match.eventos_admin /
//   match.respostas_do_evento.
// As tabelas novas ainda não estão em match-types.ts (gerado), daí o `any`.
const db = matchClient as any;

const COLUNAS = "id, title, description, starts_at, ends_at, location, address, created_at, updated_at";

/** Anteriores aparecem por 90 dias; depois somem da aba (continuam no admin). */
const DIAS_DE_ANTERIORES = 90;

export interface EventoComResposta extends MatchEvento {
  minha_resposta: RespostaEvento | null;
}

export interface EventoAdmin extends MatchEvento {
  confirmados: number;
  recusados: number;
}

export interface RespostaDoEvento {
  user_id: string;
  nome: string | null;
  email: string | null;
  empresa: string | null;
  company_id: string | null;
  status: RespostaEvento;
  responded_at: string;
}

export const eventosKeys = {
  todos: ["match", "eventos"] as const,
  lista: (userId: string | undefined) => ["match", "eventos", "lista", userId] as const,
  admin: ["match", "eventos", "admin"] as const,
  respostas: (eventId: string | null) => ["match", "eventos", "respostas", eventId] as const,
};

/** Mensagem para quem tentou responder e não conseguiu. */
export function mensagemDeErroDaResposta(err: unknown): string {
  if (isNetworkError(err)) return "Sem conexão. Confira a internet e tente de novo.";
  const msg = String((err as { message?: string })?.message ?? "");
  if (msg.includes("event_started")) return "Esse evento já começou, então as respostas estão encerradas.";
  if (msg.includes("event_not_found")) return "Esse evento não existe mais.";
  if (msg.includes("forbidden")) return "Sua conta não tem acesso ao Match para responder.";
  return "Não foi possível salvar sua resposta. Tente de novo.";
}

// ── Quem usa o Match ────────────────────────────────────────────────────────

/** Eventos dos próximos dias e dos últimos 90, com a resposta de quem está logado. */
export function useMatchEventos() {
  const { user } = useAuthContext();
  const userId: string | undefined = user?.id;
  return useQuery({
    queryKey: eventosKeys.lista(userId),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<EventoComResposta[]> => {
      const desde = new Date(Date.now() - DIAS_DE_ANTERIORES * 86_400_000).toISOString();
      const [eventos, respostas] = await Promise.all([
        db.from("events").select(COLUNAS).gte("starts_at", desde).order("starts_at", { ascending: true }),
        // A equipe lê as respostas de todos: filtrar pela própria.
        db.from("event_responses").select("event_id, status").eq("user_id", userId),
      ]);
      if (eventos.error) throw eventos.error;
      if (respostas.error) throw respostas.error;
      const minha = new Map<string, RespostaEvento>(
        (respostas.data ?? []).map((r: { event_id: string; status: RespostaEvento }) => [r.event_id, r.status]),
      );
      return ((eventos.data ?? []) as MatchEvento[]).map((e) => ({ ...e, minha_resposta: minha.get(e.id) ?? null }));
    },
  });
}

/** Quantos eventos abertos ainda esperam resposta (número na aba Eventos). */
export function useEventosSemResposta(): number {
  const { data } = useMatchEventos();
  return data ? contarSemResposta(data) : 0;
}

/** Confirma ou recusa presença; a tela muda na hora e volta atrás se der erro. */
export function useResponderEvento() {
  const qc = useQueryClient();
  const { user, company } = useAuthContext();
  const key = eventosKeys.lista(user?.id);
  return useMutation({
    mutationFn: async ({ eventId, status }: { eventId: string; status: RespostaEvento }) => {
      const { error } = await db.rpc("responder_evento", {
        p_event_id: eventId,
        p_status: status,
        p_company_id: company?.id ?? null,
      });
      if (error) throw error;
    },
    onMutate: async ({ eventId, status }) => {
      await qc.cancelQueries({ queryKey: key });
      const anterior = qc.getQueryData<EventoComResposta[]>(key);
      qc.setQueryData<EventoComResposta[]>(key, (lista) =>
        lista?.map((e) => (e.id === eventId ? { ...e, minha_resposta: status } : e)),
      );
      return { anterior };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.anterior) qc.setQueryData(key, ctx.anterior);
      toast.error(mensagemDeErroDaResposta(err));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: eventosKeys.admin });
    },
  });
}

// ── Admin ───────────────────────────────────────────────────────────────────

export function useAdminEventos(enabled = true) {
  return useQuery({
    queryKey: eventosKeys.admin,
    enabled,
    queryFn: async (): Promise<EventoAdmin[]> => {
      const { data, error } = await db.rpc("eventos_admin");
      if (error) throw error;
      return (data ?? []) as EventoAdmin[];
    },
  });
}

export function useRespostasDoEvento(eventId: string | null) {
  return useQuery({
    queryKey: eventosKeys.respostas(eventId),
    enabled: !!eventId,
    queryFn: async (): Promise<RespostaDoEvento[]> => {
      const { data, error } = await db.rpc("respostas_do_evento", { p_event_id: eventId });
      if (error) throw error;
      return (data ?? []) as RespostaDoEvento[];
    },
  });
}

export interface EventoForm {
  id?: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  location: string;
  address: string | null;
}

export function useSalvarEvento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (form: EventoForm) => {
      const row = {
        title: form.title.trim(),
        description: form.description?.trim() || null,
        starts_at: form.starts_at,
        ends_at: form.ends_at || null,
        location: form.location.trim(),
        address: form.address?.trim() || null,
      };
      const { error } = form.id
        ? await db.from("events").update(row).eq("id", form.id)
        : await db.from("events").insert(row);
      if (error) throw error;
    },
    onSuccess: (_d, form) => {
      toast.success(form.id ? "Evento atualizado" : "Evento criado");
      qc.invalidateQueries({ queryKey: eventosKeys.todos });
    },
    onError: (err: Error) => {
      toast.error(isNetworkError(err) ? "Sem conexão. Tente de novo." : `Não foi possível salvar o evento: ${err.message}`);
    },
  });
}

export function useExcluirEvento() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await db.from("events").delete().eq("id", eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Evento excluído");
      qc.invalidateQueries({ queryKey: eventosKeys.todos });
    },
    onError: (err: Error) => {
      toast.error(`Não foi possível excluir o evento: ${err.message}`);
    },
  });
}
