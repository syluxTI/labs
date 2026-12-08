import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDaFuncao } from "@/lib/academia/erro-da-funcao";
import { ACADEMIA_KEY, academiaRpc } from "./academiaDb";

/**
 * Ata da devolutiva.
 *
 * O portão é humano: a IA rascunha, o professor revisa e libera. Enquanto
 * estiver `draft`, o aluno não vê nada — a filtragem por `approved` é no
 * servidor, então não depende de a tela lembrar de esconder.
 */

export const ATA_KEY = [ACADEMIA_KEY, "ata"];

export interface AtaConteudo {
  participantes?: string[];
  resumo?: string;
  areas_prioritarias?: string[];
  proximos_passos?: { acao: string; prazo?: string }[];
}

export interface MinhaAta {
  meeting_id: string;
  session_date: string;
  ata: AtaConteudo;
  aprovada_em: string;
  consultor_nome: string;
}

/** O que o aluno vê — só ata aprovada. */
export function useMinhaAta() {
  return useQuery({
    queryKey: [...ATA_KEY, "minha"],
    queryFn: async (): Promise<MinhaAta | null> => {
      const { data, error } = await academiaRpc("minha_ata_devolutiva");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as MinhaAta) ?? null;
    },
  });
}

/** Uma ata do histórico do aluno. */
export interface AtaDoAluno {
  meeting_id: string;
  kind: string;
  titulo: string | null;
  session_date: string;
  ata: AtaConteudo;
  aprovada_em: string;
  consultor_nome: string;
}

/**
 * Todas as atas aprovadas do aluno.
 *
 * Substitui o `LIMIT 1` que existia: com a conversa avulsa do CS entrando, uma
 * ata só significaria esconder as outras — e, pior, a mais recente passaria a
 * ser a do CS, ocupando o lugar da devolutiva na tela.
 */
export function useMinhasAtas() {
  return useQuery({
    queryKey: [...ATA_KEY, "minhas"],
    queryFn: async (): Promise<AtaDoAluno[]> => {
      const { data, error } = await academiaRpc("minhas_atas");
      if (error) throw error;
      return (data ?? []) as AtaDoAluno[];
    },
  });
}

export interface AtaParaRevisar {
  id: string;
  session_date: string;
  matricula_id: string;
  kind: string;
  titulo: string | null;
  aluno_nome: string | null;
  ata: AtaConteudo | null;
  ata_status: string | null;
  transcript_status: string | null;
  /** 'rascunho' = a IA escreveu. 'sem_transcricao' = precisa de ata na mão. */
  situacao: "rascunho" | "sem_transcricao";
}

/** Fila de revisão do staff: rascunhos esperando leitura humana. */
export function useAtasParaRevisar(habilitado: boolean) {
  return useQuery({
    queryKey: [...ATA_KEY, "revisao"],
    queryFn: async (): Promise<AtaParaRevisar[]> => {
      // RPC e não leitura direta: `ata` saiu do GRANT de SELECT da tabela
      // (a policy do aluno dá acesso à LINHA inteira, e com a coluna aberta ele
      // lia a ata em RASCUNHO pelo PostgREST). Quem precisa do campo passa por
      // função SECURITY DEFINER, que confere staff.
      const { data, error } = await academiaRpc("staff_atas_para_revisar");
      if (error) throw error;
      return (data ?? []) as AtaParaRevisar[];
    },
    enabled: habilitado,
  });
}

export function useAprovarAta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetingId, ata }: { meetingId: string; ata?: AtaConteudo }) => {
      const { error } = await academiaRpc("aprovar_ata", {
        p_meeting_id: meetingId,
        p_ata: ata ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ATA_KEY });
      toast.success("Ata liberada para o aluno.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível aprovar"),
  });
}

export function useReabrirAta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { error } = await academiaRpc("reabrir_ata", { p_meeting_id: meetingId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ATA_KEY });
      toast.info("Ata voltou a rascunho — o aluno deixou de vê-la.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível reabrir"),
  });
}

/** Dispara a geração à mão, quando a transcrição chegou e o cron ainda não passou. */
export function useGerarAta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (meetingId: string) => {
      const { error } = await supabase.functions.invoke("generate-academia-ata", {
        body: { meeting_id: meetingId, force: true },
      });
      if (error) throw new Error(await mensagemDaFuncao(error, "Não foi possível gerar a ata"));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ATA_KEY });
      toast.success("Ata rascunhada.");
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível gerar"),
  });
}

/**
 * Gravar a ata sem publicar.
 *
 * Até aqui o único caminho de escrita a partir da tela era `aprovar_ata`:
 * editar obrigava a publicar no mesmo clique. Quem quisesse corrigir metade do
 * texto e voltar no dia seguinte não tinha como, e quem clicasse errado
 * publicava.
 *
 * A mesma função também é o que permite ESCREVER a ata à mão quando a
 * transcrição nunca chegou — escrever à mão é salvar um rascunho numa reunião
 * que ainda não tem ata.
 */
export function useSalvarAta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ meetingId, ata }: { meetingId: string; ata: AtaConteudo }) => {
      const { error } = await academiaRpc("staff_salvar_ata", {
        p_meeting_id: meetingId,
        p_ata: ata,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ATA_KEY });
      toast.success("Rascunho salvo", {
        description: "O aluno ainda não vê. Libere quando estiver pronta.",
      });
    },
    // `err.message` e não `mensagemDaFuncao`: esta é uma RPC, e a mensagem do
    // RAISE do Postgres já chega aqui inteira ("Esta ata já foi liberada.
    // Reabra antes de editar."). `mensagemDaFuncao` é para edge function, onde
    // a causa vem escondida no corpo da resposta.
    onError: (err: Error) => toast.error(err.message || "Não foi possível salvar a ata"),
  });
}
