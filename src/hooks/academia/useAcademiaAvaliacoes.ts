import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";

/**
 * Avaliações da Academia: exercício dentro da videoaula, prova de módulo e
 * prova final da trilha — um motor só, três escopos.
 *
 * Admin lê `questoes` (com gabarito). Aluno lê `questoes_publicas`, que remove
 * answer/explanation/rubric. São duas fontes distintas de propósito; nunca
 * apontar a UI do aluno para `questoes`.
 */

export type AvaliacaoScope = "aula" | "modulo" | "disciplina" | "trilha";
export type AvaliacaoKind = "exercicio" | "atividade" | "prova";
export type TentativaStatus = "em_andamento" | "submetida" | "corrigida" | "anulada";

export interface Avaliacao {
  id: string;
  scope: AvaliacaoScope;
  kind: AvaliacaoKind;
  modulo_id: string | null;
  disciplina_id: string | null;
  aula_id: string | null;
  title: string;
  description: string | null;
  instructions: string | null;
  /**
   * LEGADO. A minutagem passou a ser POR QUESTÃO
   * (`QuestaoAdmin.trigger_at_seconds`) — ver 20260918160000. Estes dois campos
   * só sobrevivem como reserva das Perguntas cadastradas antes da mudança; o
   * formulário do admin não grava mais nenhum dos dois.
   */
  trigger_at_seconds: number | null;
  trigger_at_percent: number | null;
  blocks_video: boolean;
  /**
   * Perguntas do vídeo: o diálogo não fecha enquanto o aluno não acerta, com
   * tentativas ilimitadas. Mais forte que `blocks_video`, que interrompe mas
   * sempre admitiu "responder depois".
   */
  require_correct: boolean;
  passing_score: number | null;
  max_attempts: number | null;
  time_limit_seconds: number | null;
  shuffle_questions: boolean;
  show_feedback: "never" | "after_submit" | "after_pass";
  is_published: boolean;
  sort_order: number;
}

/** Questão com gabarito — só o admin enxerga. */
export interface QuestaoAdmin {
  id: string;
  avaliacao_id: string;
  text: string;
  description: string | null;
  input_type: string;
  config: Record<string, unknown>;
  points: number;
  order_index: number;
  is_required: boolean;
  /**
   * Segundo do vídeo em que ESTA questão abre. Só vale nas Perguntas da aula
   * (scope='aula', kind='exercicio'); nas provas e atividades é null, porque
   * elas não abrem sozinhas.
   *
   * Não é gabarito — `questoes_publicas` entrega este campo ao aluno de
   * propósito, já que é o navegador que abre o diálogo na hora certa.
   */
  trigger_at_seconds: number | null;
  is_active: boolean;
}

/** Questão sem gabarito — o que o aluno recebe. */
export type QuestaoPublica = Omit<QuestaoAdmin, "is_active">;

export interface Tentativa {
  id: string;
  avaliacao_id: string;
  attempt_number: number;
  status: TentativaStatus;
  started_at: string;
  submitted_at: string | null;
  score: number | null;
  max_score: number | null;
  passed: boolean | null;
}

const AV_KEY = [ACADEMIA_KEY, "avaliacoes"] as const;

// ── Leitura ────────────────────────────────────────────────────────

/** Todas as avaliações visíveis ao caller (RLS decide se inclui rascunho). */
export function useAvaliacoes() {
  return useQuery({
    queryKey: AV_KEY,
    queryFn: async (): Promise<Avaliacao[]> => {
      const { data, error } = await academiaTable("avaliacoes")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Avaliacao[];
    },
  });
}

export function useQuestoesAdmin(avaliacaoId: string | null) {
  return useQuery({
    queryKey: [...AV_KEY, "questoes-admin", avaliacaoId],
    queryFn: async (): Promise<QuestaoAdmin[]> => {
      const { data, error } = await academiaTable("questoes")
        .select("*")
        .eq("avaliacao_id", avaliacaoId!)
        .eq("is_active", true)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data ?? []) as QuestaoAdmin[];
    },
    enabled: !!avaliacaoId,
  });
}

export function useQuestoesPublicas(avaliacaoId: string | null) {
  return useQuery({
    queryKey: [...AV_KEY, "questoes-publicas", avaliacaoId],
    queryFn: async (): Promise<QuestaoPublica[]> => {
      const { data, error } = await academiaTable("questoes_publicas")
        .select("*")
        .eq("avaliacao_id", avaliacaoId!)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data ?? []) as QuestaoPublica[];
    },
    enabled: !!avaliacaoId,
  });
}

/** Tentativas do próprio aluno (a RLS já limita à matrícula ativa). */
export function useMinhasTentativas() {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "tentativas"],
    queryFn: async (): Promise<Tentativa[]> => {
      const { data, error } = await academiaTable("tentativas")
        .select("id, avaliacao_id, attempt_number, status, started_at, submitted_at, score, max_score, passed")
        .order("attempt_number", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Tentativa[];
    },
  });
}

export function useRespostasDaTentativa(tentativaId: string | null) {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "respostas", tentativaId],
    queryFn: async () => {
      const { data, error } = await academiaTable("respostas")
        .select("id, questao_id, value, is_correct, points_awarded, feedback")
        .eq("tentativa_id", tentativaId!);
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        questao_id: string;
        value: unknown;
        is_correct: boolean | null;
        points_awarded: number | null;
        feedback: string | null;
      }>;
    },
    enabled: !!tentativaId,
  });
}

// ── Escrita do admin ───────────────────────────────────────────────

function useInvalidateAvaliacoes() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: AV_KEY });
    qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "modulos"] });
  };
}

export type AvaliacaoInput = Omit<Avaliacao, "id"> & { id?: string };

export function useSaveAvaliacao() {
  const invalidate = useInvalidateAvaliacoes();
  return useMutation({
    mutationFn: async (input: AvaliacaoInput) => {
      const { id, ...campos } = input;
      const q = id
        ? academiaTable("avaliacoes").update(campos).eq("id", id)
        : academiaTable("avaliacoes").insert(campos);
      const { error } = await q;
      if (error) {
        // uq_academia_prova_trilha: só uma prova de trilha publicada.
        if ((error as { code?: string }).code === "23505") {
          throw new Error("Já existe uma prova final da trilha publicada. Despublique a outra primeiro.");
        }
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Avaliação salva");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar avaliação"),
  });
}

/**
 * Apaga pela RPC, e não por `DELETE` na tabela: o FK de `tentativas` é
 * RESTRICT e só `admin_delete_avaliacao` apaga as tentativas e respostas dos
 * alunos junto. Admin apaga a qualquer momento, respondida ou não.
 */
export function useDeleteAvaliacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await academiaRpc("admin_delete_avaliacao", {
        p_avaliacao_id: id,
      });
      if (error) throw error;
      return data as { tentativas: number; respostas: number };
    },
    onSuccess: (res) => {
      toast.success(
        res?.tentativas
          ? `Avaliação excluída, com ${res.tentativas} tentativa(s) de alunos`
          : "Avaliação excluída",
      );
      // Tentativas somem: progresso, fila de correção e acompanhamento mudam.
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao excluir avaliação"),
  });
}

export type QuestaoInput = Omit<QuestaoAdmin, "id" | "order_index" | "is_active"> & {
  id?: string;
};

export function useSaveQuestao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: QuestaoInput) => {
      const { id, ...campos } = input;
      if (id) {
        const { error } = await academiaTable("questoes").update(campos).eq("id", id);
        if (error) throw error;
        return;
      }
      const { data: last, error: maxErr } = await academiaTable("questoes")
        .select("order_index")
        .eq("avaliacao_id", campos.avaliacao_id)
        .order("order_index", { ascending: false })
        .limit(1);
      if (maxErr) throw maxErr;
      const next = ((last?.[0]?.order_index as number | undefined) ?? -1) + 1;
      const { error } = await academiaTable("questoes").insert({ ...campos, order_index: next });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      toast.success("Questão salva");
      qc.invalidateQueries({ queryKey: [...AV_KEY, "questoes-admin", vars.avaliacao_id] });
      qc.invalidateQueries({ queryKey: [...AV_KEY, "questoes-publicas", vars.avaliacao_id] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar questão"),
  });
}

export function useDeleteQuestao() {
  const qc = useQueryClient();
  return useMutation({
    // Mesma razão de useDeleteAvaliacao: o FK de `respostas` é RESTRICT. A RPC
    // apaga as respostas e fecha tentativas que só esperavam esta questão.
    mutationFn: async (vars: { id: string; avaliacaoId: string }) => {
      const { data, error } = await academiaRpc("admin_delete_questao", {
        p_questao_id: vars.id,
      });
      if (error) throw error;
      return data as { respostas: number; tentativas_fechadas: number };
    },
    onSuccess: (res) => {
      toast.success(
        res?.respostas
          ? `Questão excluída, com ${res.respostas} resposta(s) de alunos`
          : "Questão excluída",
      );
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useReorderQuestoes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { avaliacaoId: string; ids: string[] }) => {
      const { error } = await academiaRpc("reorder_questoes", {
        p_avaliacao_id: vars.avaliacaoId,
        p_ids: vars.ids,
      });
      if (error) throw error;
    },
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: [...AV_KEY, "questoes-admin", vars.avaliacaoId] });
      qc.invalidateQueries({ queryKey: [...AV_KEY, "questoes-publicas", vars.avaliacaoId] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao reordenar questões"),
  });
}

// ── Escrita do aluno ───────────────────────────────────────────────

export function useStartTentativa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (avaliacaoId: string): Promise<string> => {
      const { data, error } = await academiaRpc("start_tentativa", {
        p_avaliacao_id: avaliacaoId,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "tentativas"] }),
    onError: (err: Error) => toast.error(err.message || "Não foi possível iniciar"),
  });
}

export function useSaveResposta() {
  return useMutation({
    mutationFn: async (vars: { tentativaId: string; questaoId: string; value: unknown }) => {
      const { error } = await academiaRpc("save_resposta", {
        p_tentativa_id: vars.tentativaId,
        p_questao_id: vars.questaoId,
        p_value: vars.value,
      });
      if (error) throw error;
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar resposta"),
  });
}

/** O que volta do "Verificar" de uma questão da atividade. */
/**
 * Amarra uma atividade a uma aula (ou devolve ao módulo, com aulaId null).
 *
 * Vai por RPC porque a troca envolve três colunas — `scope`, `aula_id` e
 * `modulo_id` — e o CHECK de escopo do banco não admite estado intermediário:
 * um UPDATE em duas etapas violaria a constraint no meio do caminho.
 */
export function useAtribuirAtividade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { avaliacaoId: string; aulaId: string | null }) => {
      const { error } = await academiaRpc("admin_atribuir_atividade", {
        p_avaliacao_id: vars.avaliacaoId,
        p_aula_id: vars.aulaId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "avaliacoes"] });
      toast.success("Atividade movida");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível mover a atividade"),
  });
}

export interface VerificacaoResposta {
  is_correct: boolean | null;
  points_awarded: number | null;
  explanation: string | null;
  calc_steps: { descricao: string; valor: string }[];
}

/**
 * Corrige UMA resposta na hora — o botão "Verificar" da atividade.
 *
 * Vai ao servidor a cada questão de propósito: o gabarito não desce para o
 * navegador (`questoes_publicas` não traz `answer`), então comparar aqui seria
 * impossível sem antes vazar a resposta certa.
 */
export function useVerificarResposta() {
  return useMutation({
    mutationFn: async (vars: {
      tentativaId: string;
      questaoId: string;
      value: unknown;
    }): Promise<VerificacaoResposta> => {
      const { data, error } = await academiaRpc("verificar_resposta", {
        p_tentativa_id: vars.tentativaId,
        p_questao_id: vars.questaoId,
        p_value: vars.value,
      });
      if (error) throw error;
      const linha = (Array.isArray(data) ? data[0] : data) as VerificacaoResposta;
      return { ...linha, calc_steps: linha?.calc_steps ?? [] };
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível verificar"),
  });
}

/**
 * Confere uma Pergunta do vídeo em modo TREINO — sem tentativa e sem limite.
 *
 * Existe porque `start_tentativa` recusa quem já passou ("Você já foi aprovado
 * nesta avaliação"), e é assim que tem de ser: a aprovação é o que libera
 * concluir a aula, e refazer não pode pôr isso em risco. `treinar_resposta`
 * corrige por fora do ciclo — não grava resposta, não abre tentativa, não toca
 * em `passed` —, então o aluno refaz quantas vezes quiser.
 *
 * Devolve o MESMO `VerificacaoResposta` de `useVerificarResposta`: os dois
 * alimentam o mesmo popup de explicação.
 */
export function useTreinarResposta() {
  return useMutation({
    mutationFn: async (vars: {
      questaoId: string;
      value: unknown;
    }): Promise<VerificacaoResposta> => {
      const { data, error } = await academiaRpc("treinar_resposta", {
        p_questao_id: vars.questaoId,
        p_value: vars.value,
      });
      if (error) throw error;
      const linha = (Array.isArray(data) ? data[0] : data) as VerificacaoResposta;
      return { ...linha, calc_steps: linha?.calc_steps ?? [] };
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível verificar"),
  });
}

export interface ResultadoTentativa {
  status: TentativaStatus;
  score: number | null;
  max_score: number | null;
  passed: boolean | null;
}

export function useSubmitTentativa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (tentativaId: string): Promise<ResultadoTentativa> => {
      const { data, error } = await academiaRpc("submit_tentativa", {
        p_tentativa_id: tentativaId,
      });
      if (error) throw error;
      // A RPC devolve TABLE(...) — o PostgREST entrega um array de uma linha.
      const linha = Array.isArray(data) ? data[0] : data;
      return linha as ResultadoTentativa;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "tentativas"] });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "completions"] });
      // O MAPA também muda, e esquecer dele era o pior dos dois mundos: o aluno
      // passava na prova do módulo e continuava vendo o módulo seguinte
      // trancado — porque `meu_mapa_liberacao`, que é quem decide o cadeado,
      // seguia em cache com a resposta de antes da aprovação.
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "mapa-liberacao"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao enviar"),
  });
}

export function useGradeResposta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { respostaId: string; points: number; feedback?: string }) => {
      const { error } = await academiaRpc("grade_resposta", {
        p_resposta_id: vars.respostaId,
        p_points: vars.points,
        p_feedback: vars.feedback ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Resposta corrigida");
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "tentativas"] });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "respostas"] });
      // A correção humana é o que aprova a tentativa com dissertativa — e a
      // aprovação abre módulo e disciplina. Mesmo motivo de submit_tentativa.
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "mapa-liberacao"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao corrigir"),
  });
}
