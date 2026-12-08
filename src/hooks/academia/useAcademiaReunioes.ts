import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDaFuncao } from "@/lib/academia/erro-da-funcao";
import type { ReuniaoDoAluno } from "@/lib/academia/reunioes-do-aluno";
import { ACADEMIA_KEY, academiaRpc } from "./academiaDb";

/**
 * Agendamento da devolutiva.
 *
 * Sobre o nome: existem `useCSAvailability` e `useCsAvailability` em
 * `src/hooks/core/`, diferindo só por uma letra maiúscula, chamando a mesma
 * edge function e devolvendo shapes diferentes. Uma terceira variante nesse
 * padrão seria armadilha garantida — daí o nome descrever a REUNIÃO, não a
 * disponibilidade.
 */

const REUNIOES_KEY = [ACADEMIA_KEY, "reunioes"];

export interface SlotDisponivel {
  available_date: string;
  start_time: string;
  end_time: string;
}

export interface MinhaDevolutiva {
  id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  status: string;
  meeting_url: string | null;
  consultor_nome: string;
}

async function invocar<T>(fn: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body: body ?? {} });
  if (error) {
    // O corpo da resposta traz a mensagem útil ("esse horário não está mais
    // disponível"); o `error` do supabase-js só diz que houve status != 2xx.
    // Ele vem em `error.context`, e NÃO em `data` — que é null neste caminho.
    throw new Error(await mensagemDaFuncao(error, "Não foi possível concluir"));
  }
  if ((data as { error?: string } | null)?.error) {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}

export interface DisponibilidadeDevolutiva {
  slots: SlotDisponivel[];
  /**
   * `diagnostico_pendente` — ainda não há o que analisar.
   * `sem_professor_da_area` — a dor do aluno não tem especialista cadastrado, e
   * nenhuma espera resolve: a tela manda falar com a equipe.
   */
  motivo?: string;
  data_minima?: string;
  /** A área da dor que escolheu o professor destes horários. */
  area?: string | null;
}

/** Horários oferecidos ao aluno. Vazio + `diagnostico_pendente` é estado normal. */
export function useSlotsDevolutiva(habilitado: boolean) {
  return useQuery({
    queryKey: [...REUNIOES_KEY, "slots"],
    queryFn: () => invocar<DisponibilidadeDevolutiva>("academia-get-availability"),
    enabled: habilitado,
    staleTime: 30_000,
  });
}

/** A devolutiva já marcada, se houver. */
export function useMinhaDevolutiva() {
  return useQuery({
    queryKey: [...REUNIOES_KEY, "minha"],
    queryFn: async (): Promise<MinhaDevolutiva | null> => {
      const { data, error } = await academiaRpc("minha_devolutiva");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as MinhaDevolutiva) ?? null;
    },
  });
}

export function useMarcarDevolutiva() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slot: { session_date: string; start_time: string; end_time: string }) =>
      invocar<{ meeting_id: string; host_name: string; link_pendente: boolean }>(
        "academia-book-devolutiva",
        slot,
      ),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
      toast.success(`Devolutiva marcada com ${r.host_name}.`);
      // O link é criado depois da reunião, e falhar nele não desmarca nada —
      // dizer isso evita o aluno achar que o agendamento não valeu.
      if (r.link_pendente) {
        toast.info("O link do Meet aparece aqui em instantes.");
      }
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível marcar"),
  });
}

/**
 * Todas as reuniões do aluno, de qualquer tipo.
 *
 * Separada de `useMinhaDevolutiva` de propósito: aquela alimenta o fluxo de
 * MARCAR a devolutiva (prazo, disponibilidade, relatório) e depende de haver no
 * máximo uma. Esta é a lista, e existe porque a conversa avulsa do CS ficava
 * invisível dentro da plataforma — o aluno recebia o convite do Google e não
 * achava a reunião no app.
 */
export function useMinhasReunioes() {
  return useQuery({
    queryKey: [...REUNIOES_KEY, "todas"],
    queryFn: async (): Promise<ReuniaoDoAluno[]> => {
      const { data, error } = await academiaRpc("minhas_reunioes");
      if (error) throw error;
      return (data ?? []) as ReuniaoDoAluno[];
    },
  });
}
