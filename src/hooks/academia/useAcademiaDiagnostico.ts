import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";
import type { PerguntaRow } from "@/lib/academia/diagnostico-input";

export interface DiagnosticoBloco {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  icon: string | null;
  order_index: number;
  weight: number;
  is_published: boolean;
  perguntas: (PerguntaRow & { order_index: number; bloco_id: string; is_active: boolean })[];
}

export interface DiagnosticoSessao {
  id: string;
  status: "em_andamento" | "concluido";
  current_bloco_id: string | null;
  current_question_index: number;
  overall_score: number | null;
  maturity_level: string | null;
  started_at: string;
  completed_at: string | null;
}

const DIAG_KEY = [ACADEMIA_KEY, "diagnostico"] as const;

/**
 * Blocos + perguntas numa única ida ao banco.
 *
 * O equivalente no Vanguard (`useDiagnosticBlocks`) dispara uma query de
 * perguntas POR BLOCO dentro de um Promise.all — N+1 que cresce com o número de
 * pilares.
 */
export function useDiagnosticoBlocos() {
  return useQuery({
    queryKey: [...DIAG_KEY, "blocos"],
    queryFn: async (): Promise<DiagnosticoBloco[]> => {
      const [blocosRes, perguntasRes] = await Promise.all([
        academiaTable("diagnostico_blocos")
          .select("*")
          .order("order_index", { ascending: true }),
        academiaTable("diagnostico_perguntas")
          .select("*")
          .eq("is_active", true)
          .order("order_index", { ascending: true }),
      ]);
      if (blocosRes.error) throw blocosRes.error;
      if (perguntasRes.error) throw perguntasRes.error;

      const perguntas = (perguntasRes.data ?? []) as DiagnosticoBloco["perguntas"];
      return ((blocosRes.data ?? []) as Omit<DiagnosticoBloco, "perguntas">[]).map((b) => ({
        ...b,
        perguntas: perguntas.filter((q) => q.bloco_id === b.id),
      }));
    },
    staleTime: 2 * 60_000,
  });
}

/**
 * A sessão de diagnóstico DO USUÁRIO LOGADO.
 *
 * O `.eq("user_id", ...)` não é redundante com a RLS, e a falta dele já deu
 * problema: a policy `academia_diag_sessao_read` permite `is_staff()`, porque a
 * equipe precisa ler o diagnóstico dos alunos para acompanhar. Sem filtro, esta
 * consulta — que é `order by started_at desc limit 1` — devolvia para quem é do
 * time a sessão MAIS RECENTE DE QUALQUER ALUNO, e a tela do aluno aparecia
 * preenchida com as respostas de outra pessoa.
 *
 * Regra que fica: RLS decide o que PODE ser lido; a consulta decide o que ESTÁ
 * SENDO PEDIDO. Confundir os dois faz a tela mentir sobre de quem é o dado.
 */
export function useDiagnosticoSessao(enabled = true) {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: [...DIAG_KEY, "sessao", user?.id],
    queryFn: async (): Promise<DiagnosticoSessao | null> => {
      const { data, error } = await academiaTable("diagnostico_sessoes")
        .select(
          "id, status, current_bloco_id, current_question_index, overall_score, maturity_level, started_at, completed_at",
        )
        .eq("user_id", user!.id)
        .order("started_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return ((data ?? [])[0] as DiagnosticoSessao) ?? null;
    },
    enabled: enabled && !!user?.id,
  });
}

export function useIniciarDiagnostico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<string> => {
      const { data, error } = await academiaRpc("iniciar_diagnostico");
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [...DIAG_KEY, "sessao"] }),
    onError: (err: Error) => toast.error(err.message || "Não foi possível iniciar o diagnóstico"),
  });
}

export function useDiagnosticoRespostas(sessaoId: string | null) {
  return useQuery({
    queryKey: [...DIAG_KEY, "respostas", sessaoId],
    queryFn: async (): Promise<Record<string, unknown>> => {
      const { data, error } = await academiaTable("diagnostico_respostas")
        .select("pergunta_id, value")
        .eq("sessao_id", sessaoId!);
      if (error) throw error;
      const mapa: Record<string, unknown> = {};
      for (const r of (data ?? []) as { pergunta_id: string; value: unknown }[]) {
        mapa[r.pergunta_id] = r.value;
      }
      return mapa;
    },
    enabled: !!sessaoId,
  });
}

export function useSalvarResposta() {
  return useMutation({
    mutationFn: async (vars: { perguntaId: string; value: unknown; rawScore: number | null }) => {
      const { error } = await academiaRpc("salvar_resposta_diagnostico", {
        p_pergunta_id: vars.perguntaId,
        p_value: vars.value,
        p_raw_score: vars.rawScore,
      });
      if (error) throw error;
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar resposta"),
  });
}

export function useAtualizarPosicao() {
  return useMutation({
    mutationFn: async (vars: { blocoId: string; questionIndex: number }) => {
      const { error } = await academiaRpc("atualizar_posicao_diagnostico", {
        p_bloco_id: vars.blocoId,
        p_question_index: vars.questionIndex,
      });
      if (error) throw error;
    },
    // Silencioso: é só a marcação de "onde parei".
  });
}

export interface ResultadoDiagnostico {
  sessao: string;
  score: number | null;
  nivel: string | null;
}

export function useConcluirDiagnostico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<ResultadoDiagnostico> => {
      const { data, error } = await academiaRpc("concluir_diagnostico");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return linha as ResultadoDiagnostico;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: DIAG_KEY });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "minha-matricula"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao concluir o diagnóstico"),
  });
}

export function useAtalhoTestePreencherDiagnostico() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<ResultadoDiagnostico> => {
      const { data, error } = await academiaRpc("atalho_teste_preencher_diagnostico");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return linha as ResultadoDiagnostico;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível pular o diagnóstico"),
  });
}

export interface BlocoScore {
  bloco_id: string;
  raw_score: number | null;
  weighted_score: number | null;
  maturity_level: string | null;
}

export function useDiagnosticoBlocoScores(sessaoId: string | null) {
  return useQuery({
    queryKey: [...DIAG_KEY, "bloco-scores", sessaoId],
    queryFn: async (): Promise<BlocoScore[]> => {
      const { data, error } = await academiaTable("diagnostico_bloco_scores")
        .select("bloco_id, raw_score, weighted_score, maturity_level")
        .eq("sessao_id", sessaoId!);
      if (error) throw error;
      return (data ?? []) as BlocoScore[];
    },
    enabled: !!sessaoId,
  });
}

/** A área em que o aluno foi pior, como o SERVIDOR a calculou. */
export interface AreaDaDor {
  /** `financeiro | marketing | vendas | pessoas | processos | geral`. */
  area: string;
  bloco_id: string;
  bloco_titulo: string;
  nota: number;
}

/**
 * A dor do aluno — a mesma que escolhe o professor da devolutiva.
 *
 * VEM DO SERVIDOR, e não de uma conta refeita aqui sobre blocos e notas. É a
 * mesma RPC que `academia-get-availability` e `academia-book-devolutiva` usam
 * para decidir com qual especialista marcar; uma segunda implementação no
 * browser divergiria do pior jeito possível — a tela prometendo "a conversa vai
 * começar por Marketing" e a reunião indo para o professor de finanças.
 *
 * `null` = diagnóstico não concluído ou nenhum bloco pontuado. É estado normal.
 */
export function useMinhaAreaDaDor(enabled = true) {
  return useQuery({
    queryKey: [...DIAG_KEY, "area-da-dor"],
    queryFn: async (): Promise<AreaDaDor | null> => {
      const { data, error } = await academiaRpc("minha_area_da_dor");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as AreaDaDor) ?? null;
    },
    enabled,
  });
}

// ── Admin ──────────────────────────────────────────────────────────

export type BlocoInput = Omit<DiagnosticoBloco, "id" | "order_index" | "perguntas"> & {
  id?: string;
};

export function useSaveBloco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: BlocoInput) => {
      const { id, ...campos } = input;
      if (id) {
        const { error } = await academiaTable("diagnostico_blocos").update(campos).eq("id", id);
        if (error) throw error;
        return;
      }
      const { data: last, error: maxErr } = await academiaTable("diagnostico_blocos")
        .select("order_index")
        .order("order_index", { ascending: false })
        .limit(1);
      if (maxErr) throw maxErr;
      const next = ((last?.[0]?.order_index as number | undefined) ?? -1) + 1;
      const { error } = await academiaTable("diagnostico_blocos").insert({
        ...campos,
        order_index: next,
      });
      if (error) {
        if ((error as { code?: string }).code === "23505") {
          throw new Error("Já existe um bloco com esse identificador (slug).");
        }
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Bloco salvo");
      qc.invalidateQueries({ queryKey: [...DIAG_KEY, "blocos"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar bloco"),
  });
}

export function useDeleteBloco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await academiaTable("diagnostico_blocos").delete().eq("id", id);
      if (error) {
        if ((error as { code?: string }).code === "23503") {
          throw new Error(
            "Este bloco tem perguntas ou já foi respondido. Remova as perguntas ou despublique-o.",
          );
        }
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Bloco excluído");
      qc.invalidateQueries({ queryKey: [...DIAG_KEY, "blocos"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export interface DiagPerguntaInput {
  id?: string;
  bloco_id: string;
  text: string;
  description: string | null;
  input_type: string;
  config: Record<string, unknown>;
  is_required: boolean;
  weight: number;
}

export function useSaveDiagPergunta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: DiagPerguntaInput) => {
      const { id, ...campos } = input;
      if (id) {
        const { error } = await academiaTable("diagnostico_perguntas").update(campos).eq("id", id);
        if (error) throw error;
        return;
      }
      const { data: last, error: maxErr } = await academiaTable("diagnostico_perguntas")
        .select("order_index")
        .eq("bloco_id", campos.bloco_id)
        .order("order_index", { ascending: false })
        .limit(1);
      if (maxErr) throw maxErr;
      const next = ((last?.[0]?.order_index as number | undefined) ?? -1) + 1;
      const { error } = await academiaTable("diagnostico_perguntas").insert({
        ...campos,
        order_index: next,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pergunta salva");
      qc.invalidateQueries({ queryKey: [...DIAG_KEY, "blocos"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar pergunta"),
  });
}

export function useDeleteDiagPergunta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await academiaTable("diagnostico_perguntas").delete().eq("id", id);
      if (error) {
        if ((error as { code?: string }).code === "23503") {
          throw new Error("Esta pergunta já foi respondida por alguém e não pode ser apagada.");
        }
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Pergunta excluída");
      qc.invalidateQueries({ queryKey: [...DIAG_KEY, "blocos"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useReorderDiagPerguntas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { blocoId: string; ids: string[] }) => {
      const { error } = await academiaRpc("reorder_diagnostico_perguntas", {
        p_bloco_id: vars.blocoId,
        p_ids: vars.ids,
      });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...DIAG_KEY, "blocos"] }),
    onError: (err: Error) => toast.error(err.message || "Erro ao reordenar"),
  });
}

export function useReorderDiagBlocos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await academiaRpc("reorder_diagnostico_blocos", { p_ids: ids });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...DIAG_KEY, "blocos"] }),
    onError: (err: Error) => toast.error(err.message || "Erro ao reordenar"),
  });
}
