import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";
import { useToast } from "@/hooks/use-toast";
import { useAuthContext } from "@/contexts/AuthContext";
import { ACADEMIA_KEY, academiaRpc } from "./academiaDb";

/**
 * A agenda da equipe da Academia.
 *
 * Duas escolhas que divergem do CORE, e as duas de propósito:
 *
 * 1. AS REUNIÕES SÃO SÓ DA ACADEMIA. A disponibilidade atravessa os produtos
 *    (é a parte 1), mas a agenda mostrada aqui não: quem quer ver o dia inteiro
 *    da pessoa abre a agenda do produto certo ou o Google.
 *
 * 2. OS BLOQUEIOS SÃO DE TODOS OS PRODUTOS. A agenda do CORE filtra por
 *    `product='core'` e, com isso, esconde do professor um bloqueio que ele
 *    mesmo criou no CORE — embora o horário esteja de fato fechado aqui
 *    (`academia.compute_host_availability` lê a tabela SEM filtrar produto).
 *    Repetir esse filtro mostraria um dia livre que o sistema recusa, que é o
 *    tipo de divergência que ninguém liga a uma linha de código. Escreve-se
 *    com `'academia'`, lê-se tudo.
 */

const sharedClient = () => (supabase as any).schema("shared");
const PRODUTO = "academia";

export const AGENDA_KEY = [ACADEMIA_KEY, "agenda"] as const;

export interface ReuniaoDaAgenda {
  id: string;
  matricula_id: string;
  kind: string;
  title: string;
  session_date: string;
  start_time: string;
  end_time: string;
  status: string;
  meeting_url: string | null;
  was_rescheduled: boolean;
  attendance_answer: string | null;
  ata_status: string | null;
  transcript_status: string | null;
  aluno_user_id: string;
  aluno_nome: string | null;
  aluno_email: string | null;
  empresa: string | null;
  professor_user_id: string;
  professor_nome: string | null;
  professor_email: string | null;
  convidado_user_id: string | null;
  convidado_nome: string | null;
}

export interface BloqueioDaAgenda {
  id: string;
  consultant_id: string;
  block_date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  product: string;
  created_by: string | null;
}

/** Reuniões do intervalo, com aluno, empresa e professor já resolvidos. */
export function useAgendaAcademia(de: string, ate: string) {
  return useQuery({
    queryKey: [...AGENDA_KEY, "reunioes", de, ate] as const,
    queryFn: async (): Promise<ReuniaoDaAgenda[]> => {
      const { data, error } = await academiaRpc("staff_agenda", { p_de: de, p_ate: ate });
      if (error) throw error;
      return (data ?? []) as ReuniaoDaAgenda[];
    },
  });
}

/** Bloqueios do intervalo — de todos os produtos, ver o comentário do topo. */
export function useBloqueiosAcademia(de: string, ate: string) {
  return useQuery({
    queryKey: [...AGENDA_KEY, "bloqueios", de, ate] as const,
    queryFn: async (): Promise<BloqueioDaAgenda[]> => {
      const { data, error } = await sharedClient()
        .from("consultant_blocked_times")
        .select("*")
        .gte("block_date", de)
        .lte("block_date", ate)
        .order("block_date", { ascending: true })
        .order("start_time", { ascending: true });
      if (error) throw error;
      return (data ?? []) as BloqueioDaAgenda[];
    },
  });
}

export function useCriarBloqueioAcademia() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (input: {
      consultant_ids: string[];
      block_date: string;
      start_time: string;
      end_time: string;
      reason: string;
    }) => {
      if (!user?.id) throw new Error("Sem usuário");
      const linhas = input.consultant_ids.map((cid) => ({
        consultant_id: cid,
        block_date: input.block_date,
        start_time: input.start_time,
        end_time: input.end_time,
        reason: input.reason,
        product: PRODUTO,
        created_by: user.id,
      }));
      const { error } = await sharedClient().from("consultant_blocked_times").insert(linhas);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: AGENDA_KEY });
      toast({
        title: "Horário bloqueado",
        description: "Fica indisponível em todos os produtos, não só na Academia.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Não deu para bloquear", description: e.message, variant: "destructive" }),
  });
}

export function useRemoverBloqueioAcademia() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sharedClient()
        .from("consultant_blocked_times")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: AGENDA_KEY });
      toast({ title: "Bloqueio removido" });
    },
    onError: (e: Error) =>
      toast({ title: "Não deu para remover", description: e.message, variant: "destructive" }),
  });
}

export function useMarcarComparecimento() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ meetingId, compareceu }: { meetingId: string; compareceu: boolean }) => {
      const { error } = await academiaRpc("staff_marcar_comparecimento", {
        p_meeting_id: meetingId,
        p_compareceu: compareceu,
      });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: AGENDA_KEY });
      toast({
        title: v.compareceu ? "Comparecimento registrado" : "Falta registrada",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Não deu para registrar", description: e.message, variant: "destructive" }),
  });
}

export function useCancelarReuniaoAcademia() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (meetingId: string) => {
      // `invokeEdgeFunction` e não `supabase.functions.invoke`: ele renova o
      // token antes de chamar (aba em background estrangula o autoRefresh e a
      // função responde 401) e lê o corpo do erro, senão a mensagem chega como
      // "non-2xx status code" e o 403 de não-staff vira um toast sem sentido.
      const { data, error } = await invokeEdgeFunction("academia-delete-meeting", {
        meeting_id: meetingId,
      });
      if (error) throw error;
      // A função pode responder 200 com `{ error }` no corpo; sem esta conferência
      // uma falha viraria toast de sucesso.
      if ((data as { error?: string } | null)?.error) {
        throw new Error((data as { error: string }).error);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: AGENDA_KEY });
      toast({
        title: "Reunião cancelada",
        description: "O evento saiu do Google Calendar e o aluno foi avisado por e-mail.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Não deu para cancelar", description: e.message, variant: "destructive" }),
  });
}

export function useRemarcarReuniaoAcademia() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: {
      meetingId: string;
      sessionDate: string;
      startTime: string;
      endTime: string;
    }) => {
      const { data, error } = await invokeEdgeFunction("academia-reschedule-meeting", {
        meeting_id: input.meetingId,
        session_date: input.sessionDate,
        start_time: input.startTime,
        end_time: input.endTime,
      });
      if (error) throw error;
      if ((data as { error?: string } | null)?.error) {
        throw new Error((data as { error: string }).error);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: AGENDA_KEY });
      toast({
        title: "Reunião remarcada",
        description: "O link do Meet mudou — o aluno recebeu o convite novo.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Não deu para remarcar", description: e.message, variant: "destructive" }),
  });
}

export interface ProfessorDaAcademia {
  id: string;
  nome: string | null;
  email: string | null;
  google_calendar_connected: boolean;
}

/**
 * Quem está no pool da Academia — a lista de quem pode ter agenda bloqueada.
 *
 * Traz também quem está no pool SEM Google Calendar. Essa pessoa não recebe
 * reunião nenhuma (é o BRL-337: sem Calendar ela nunca aparece ocupada e
 * capturaria tudo), e escondê-la aqui faria o pool parecer menor do que é —
 * justamente para quem está tentando entender por que ninguém recebe.
 */
export function useProfessoresDaAcademia(papel: "professor" | "cs" = "professor") {
  return useQuery({
    queryKey: [...AGENDA_KEY, "pool", papel] as const,
    queryFn: async (): Promise<ProfessorDaAcademia[]> => {
      const { data: pool, error } = await (supabase as any)
        .schema("academia")
        .from("cs_pool")
        .select("user_id, active")
        .eq("papel", papel);
      if (error) throw error;

      const ids = ((pool ?? []) as { user_id: string; active: boolean }[])
        .filter((p) => p.active)
        .map((p) => p.user_id);
      if (ids.length === 0) return [];

      const [{ data: perfis }, { data: staff }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email").in("id", ids),
        supabase.from("staff_profiles").select("id, google_calendar_connected").in("id", ids),
      ]);

      return ids.map((id) => {
        const p = (perfis ?? []).find((x) => x.id === id);
        const s = (staff ?? []).find((x) => x.id === id);
        return {
          id,
          nome: p?.full_name ?? null,
          email: p?.email ?? null,
          google_calendar_connected: !!s?.google_calendar_connected,
        };
      });
    },
  });
}

/**
 * Marcar uma reunião avulsa com um aluno.
 *
 * Dois passos, e o segundo pode falhar sem derrubar o primeiro: a RPC grava a
 * linha (com a checagem de choque do lado do servidor) e a edge function cria o
 * evento no Google. Se o Google falhar, a reunião EXISTE e aparece na agenda
 * sem link — é o mesmo desenho do CORE, e é melhor do que perder a marcação
 * inteira por causa de uma API de terceiro.
 */
export function useCriarReuniaoAcademia() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (input: {
      matriculaId: string;
      titulo: string;
      dia: string;
      inicio: string;
      fim: string;
      convidadoId?: string | null;
    }) => {
      const { data: id, error } = await academiaRpc("staff_criar_reuniao", {
        p_matricula_id: input.matriculaId,
        p_titulo: input.titulo,
        p_dia: input.dia,
        p_inicio: input.inicio,
        p_fim: input.fim,
        p_convidado: input.convidadoId ?? null,
      });
      if (error) throw error;

      const { error: erroEvento } = await invokeEdgeFunction("academia-create-meeting", {
        meeting_id: id,
      });
      return { id: id as string, semLink: !!erroEvento };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: AGENDA_KEY });
      toast(
        r.semLink
          ? {
              title: "Reunião marcada, mas sem link",
              description:
                "A linha foi salva e aparece na agenda. O evento no Google falhou — remarque para gerar o link.",
              variant: "destructive",
            }
          : {
              title: "Reunião marcada",
              description: "O convite foi para o e-mail de todo mundo.",
            },
      );
    },
    onError: (e: Error) =>
      toast({ title: "Não deu para marcar", description: e.message, variant: "destructive" }),
  });
}
