import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDaFuncao } from "@/lib/academia/erro-da-funcao";
import { ACADEMIA_KEY, academiaRpc } from "./academiaDb";
import type { RelatorioAcademia } from "@/types/academia-relatorio";

/**
 * O relatório do diagnóstico.
 *
 * Mesmo portão humano das atas: a IA rascunha, alguém do time lê e libera.
 * Enquanto estiver `draft`, o aluno não vê nada — quem filtra é a RPC
 * `meu_relatorio_diagnostico` no servidor, e não a tela, para esconder não
 * depender de ninguém lembrar de esconder.
 *
 * Cuidado com o nome: neste produto `devolutiva` é a REUNIÃO com o professor
 * (`useAcademiaReunioes`). Este arquivo é o relatório que ela discute.
 */

export const RELATORIO_KEY = [ACADEMIA_KEY, "relatorio-diagnostico"];

export interface MeuRelatorio {
  sessao_id: string;
  relatorio: RelatorioAcademia;
  aprovada_em: string;
  overall_score: number | null;
}

/** O que o aluno vê — só relatório aprovado. */
export function useMeuRelatorio() {
  return useQuery({
    queryKey: [...RELATORIO_KEY, "meu"],
    queryFn: async (): Promise<MeuRelatorio | null> => {
      const { data, error } = await academiaRpc("meu_relatorio_diagnostico");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as MeuRelatorio) ?? null;
    },
  });
}

export interface RelatorioParaRevisar {
  sessao_id: string;
  matricula_id: string;
  aluno_nome: string;
  empresa_nome: string;
  concluido_em: string | null;
  overall_score: number | null;
  maturity_level: string | null;
  relatorio: RelatorioAcademia | null;
  status: string;
  gerado_em: string | null;
}

export function useVejoTodosRelatorios(habilitado: boolean) {
  return useQuery({
    queryKey: [...RELATORIO_KEY, "escopo"],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await academiaRpc("ve_todos_relatorios");
      if (error) throw error;
      return data === true;
    },
    enabled: habilitado,
    staleTime: 5 * 60 * 1000,
  });
}

/** Fila de revisão do staff: o que falta aprovar primeiro. */
export function useRelatoriosParaRevisar(habilitado: boolean) {
  return useQuery({
    queryKey: [...RELATORIO_KEY, "revisao"],
    queryFn: async (): Promise<RelatorioParaRevisar[]> => {
      const { data, error } = await academiaRpc("staff_relatorios_para_revisar");
      if (error) throw error;
      return (data ?? []) as RelatorioParaRevisar[];
    },
    enabled: habilitado,
  });
}

/**
 * Gera ou regera.
 *
 * `force` sempre verdadeiro porque quem clica no botão está pedindo um texto
 * novo — a proteção que importa está no servidor, que se recusa a sobrescrever
 * relatório JÁ APROVADO.
 */
export function useGerarRelatorio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sessaoId: string) => {
      const { error } = await supabase.functions.invoke("generate-academia-relatorio", {
        body: { sessao_id: sessaoId, force: true },
      });
      if (error) throw new Error(await mensagemDaFuncao(error, "Não foi possível gerar"));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RELATORIO_KEY });
      toast.success("Relatório rascunhado.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível gerar"),
  });
}

export function useSalvarRelatorio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { sessaoId: string; relatorio: RelatorioAcademia }) => {
      const { error } = await academiaRpc("salvar_relatorio_diagnostico", {
        p_sessao_id: vars.sessaoId,
        p_relatorio: vars.relatorio,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RELATORIO_KEY });
      // Diz o efeito colateral em voz alta: salvar derruba a aprovação, e quem
      // editou um relatório já liberado precisa saber que ele saiu do ar.
      toast.success("Alterações salvas — o relatório voltou para rascunho.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível salvar"),
  });
}

export function useAprovarRelatorio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { sessaoId: string; relatorio?: RelatorioAcademia }) => {
      const { error } = await academiaRpc("aprovar_relatorio_diagnostico", {
        p_sessao_id: vars.sessaoId,
        p_relatorio: vars.relatorio ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RELATORIO_KEY });
      toast.success("Relatório liberado para o aluno.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível aprovar"),
  });
}

export function useReabrirRelatorio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sessaoId: string) => {
      const { error } = await academiaRpc("reabrir_relatorio_diagnostico", {
        p_sessao_id: sessaoId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RELATORIO_KEY });
      toast.success("Voltou para rascunho — o aluno não vê mais.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível reabrir"),
  });
}
