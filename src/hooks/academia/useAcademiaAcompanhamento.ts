import { useQuery } from "@tanstack/react-query";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";

/**
 * Acompanhamento do aluno pelo staff (CS e admin).
 *
 * O produto sempre gravou a trajetória — `academia.atividade_log` e as tabelas
 * de progresso existem desde o Bloco 1 — mas nada no frontend lia. Estes hooks
 * são o lado de leitura disso.
 *
 * A leitura depende das policies abertas na migração 20260812200000. É staff
 * GLOBAL: todo staff enxerga a trajetória de todos os alunos. A carteira de CS
 * (`matriculas.cs_user_id`, 20260914120000) fecha só o chat, não esta leitura.
 */

const ACOMP_KEY = [ACADEMIA_KEY, "acompanhamento"] as const;

export interface AlunoResumo {
  matricula_id: string;
  user_id: string;
  company_id: string;
  nome: string | null;
  email: string | null;
  empresa: string | null;
  status: string;
  etapa: string;
  aulas_concluidas: number;
  total_aulas: number;
  diagnostico_score: number | null;
  ultima_atividade: string | null;
  started_at: string;
  /** Dias DISTINTOS com acesso — não aberturas: recarregar a página não conta. */
  dias_acesso: number;
  /** Já vem efetiva do servidor: zero para quem quebrou a sequência. */
  streak_atual: number;
  streak_recorde: number;
  /** Último dia de acesso, em America/Sao_Paulo. Null para quem nunca entrou. */
  ultimo_acesso: string | null;
}

export function useAlunos() {
  return useQuery({
    queryKey: [...ACOMP_KEY, "alunos"],
    queryFn: async (): Promise<AlunoResumo[]> => {
      const { data, error } = await academiaRpc("staff_listar_alunos");
      if (error) throw error;
      return (data ?? []) as AlunoResumo[];
    },
  });
}

export interface EventoTrajetoria {
  id: number;
  event_type: string;
  ref_table: string | null;
  ref_id: string | null;
  payload: Record<string, unknown>;
  occurred_at: string;
}

/** Linha do tempo de um aluno, do mais recente para o mais antigo. */
export function useTrajetoria(matriculaId: string | null) {
  return useQuery({
    queryKey: [...ACOMP_KEY, "trajetoria", matriculaId],
    enabled: !!matriculaId,
    queryFn: async (): Promise<EventoTrajetoria[]> => {
      const { data, error } = await academiaTable("atividade_log")
        .select("id, event_type, ref_table, ref_id, payload, occurred_at")
        .eq("matricula_id", matriculaId)
        .order("occurred_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as EventoTrajetoria[];
    },
  });
}

export interface TentativaResumo {
  id: string;
  avaliacao_id: string;
  status: string;
  score: number | null;
  max_score: number | null;
  passed: boolean | null;
  started_at: string;
  submitted_at: string | null;
}

/** Provas e exercícios do aluno. */
export function useTentativasDoAluno(matriculaId: string | null) {
  return useQuery({
    queryKey: [...ACOMP_KEY, "tentativas", matriculaId],
    enabled: !!matriculaId,
    queryFn: async (): Promise<TentativaResumo[]> => {
      const { data, error } = await academiaTable("tentativas")
        .select("id, avaliacao_id, status, score, max_score, passed, started_at, submitted_at")
        .eq("matricula_id", matriculaId)
        .order("started_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as TentativaResumo[];
    },
  });
}

/** Colunas conforme `academia.diagnostico_bloco_scores` — conferidas no banco.
 *  `raw_score` é a média 1–5 do bloco; `weighted_score` já aplica o peso. */
export interface BlocoScore {
  bloco_id: string;
  raw_score: number | null;
  weighted_score: number | null;
  maturity_level: string | null;
}

/**
 * Notas por bloco do diagnóstico — o que orienta o plano de estudo na
 * devolutiva, e por isso a informação mais útil da tela para o CS.
 */
export function useDiagnosticoDoAluno(matriculaId: string | null) {
  return useQuery({
    queryKey: [...ACOMP_KEY, "diagnostico", matriculaId],
    enabled: !!matriculaId,
    queryFn: async (): Promise<{ score: number | null; blocos: BlocoScore[] }> => {
      const { data: sessoes, error } = await academiaTable("diagnostico_sessoes")
        .select("id, overall_score, status")
        .eq("matricula_id", matriculaId)
        .eq("status", "concluido")
        .order("completed_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const sessao = sessoes?.[0];
      if (!sessao) return { score: null, blocos: [] };

      const { data: scores, error: scoreErr } = await academiaTable("diagnostico_bloco_scores")
        .select("bloco_id, raw_score, weighted_score, maturity_level")
        .eq("sessao_id", sessao.id);
      if (scoreErr) throw scoreErr;
      return {
        score: (sessao.overall_score as number) ?? null,
        blocos: (scores ?? []) as BlocoScore[],
      };
    },
  });
}
