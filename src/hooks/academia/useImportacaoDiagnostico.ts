import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";
import type { PayloadIA, Rascunho } from "@/lib/academia/importacao-diagnostico";

export type StatusImportacao =
  | "pendente"
  | "processando"
  | "pronto"
  | "falhou"
  | "aplicado"
  | "descartado";

export interface Importacao {
  id: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  file_size_bytes: number | null;
  status: StatusImportacao;
  error_message: string | null;
  /** A proposta CRUA da IA. Nunca é reescrita — é a régua do diff. */
  resultado: PayloadIA | null;
  /** O que o admin editou. */
  rascunho: Rascunho | null;
  model: string | null;
  usage: { input_tokens?: number; output_tokens?: number } | null;
  applied_bloco_ids: string[] | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

const IMPORT_KEY = [ACADEMIA_KEY, "diagnostico", "importacao"] as const;
const BUCKET = "academia-materiais";

/** Teto do payload da Anthropic é 32 MB e o base64 infla 33% — 24 MB é o maior
 * arquivo que cabe com folga. O bucket aceita 100 MB, então a checagem tem que
 * ser aqui: o upload passaria e a leitura é que falharia, minutos depois. */
export const TAMANHO_MAXIMO_PDF = 24 * 1024 * 1024;

/**
 * A importação mais recente que ainda interessa.
 *
 * Uma só, e não a lista: a Academia tem UM diagnóstico, e o índice parcial
 * único no banco garante um job em voo por vez.
 */
export function useImportacaoAtual() {
  return useQuery({
    queryKey: IMPORT_KEY,
    queryFn: async (): Promise<Importacao | null> => {
      const { data, error } = await academiaTable("diagnostico_importacoes")
        .select("*")
        .neq("status", "descartado")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return (data?.[0] as Importacao) ?? null;
    },
    // O polling PRECISA parar em 'pronto': se continuar rodando enquanto o
    // admin edita a prévia, cada refetch traz o `rascunho` do servidor e
    // sobrescreve o que ele está digitando. É o bug clássico deste formato e
    // só aparece depois que tudo "está pronto".
    refetchInterval: (query) => {
      const s = (query.state.data as Importacao | null)?.status;
      return s === "pendente" || s === "processando" ? 4000 : false;
    },
  });
}

/**
 * Sobe o PDF direto para o Storage, grava a linha e dispara a leitura.
 *
 * O arquivo NUNCA passa pelo body da edge function. Se o invoke falhar por
 * rede, o job fica 'pendente' e o painel oferece "Tentar de novo" sem
 * re-upload — por isso o insert vem antes do invoke.
 */
export function useCriarImportacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      if (file.type !== "application/pdf") throw new Error("Envie um arquivo PDF.");
      if (file.size > TAMANHO_MAXIMO_PDF) {
        throw new Error(
          `O PDF tem ${(file.size / 1024 / 1024).toFixed(1)} MB. O limite é 24 MB — divida o arquivo.`,
        );
      }

      // Nome próprio no path: o original tem acento e espaço, que viram dor de
      // cabeça no Storage. O nome de verdade fica em `file_name`.
      const path = `diagnostico-import/${crypto.randomUUID()}.pdf`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: "application/pdf" });
      if (upErr) throw new Error(`Falha ao subir o arquivo: ${upErr.message}`);

      const { data: userRes } = await supabase.auth.getUser();
      const { data, error } = await academiaTable("diagnostico_importacoes")
        .insert({
          storage_bucket: BUCKET,
          storage_path: path,
          file_name: file.name,
          file_size_bytes: file.size,
          created_by: userRes?.user?.id ?? null,
        })
        .select()
        .single();

      if (error) {
        // 23505 = índice parcial único de "job em voo". Duas abas ou dois
        // admins chegam aqui; a mensagem tem que explicar, não confundir.
        if ((error as { code?: string }).code === "23505") {
          throw new Error(
            "Já existe uma importação em andamento. Espere terminar ou descarte-a antes de subir outra.",
          );
        }
        throw error;
      }

      const { error: fnErr } = await supabase.functions.invoke(
        "academia-importar-diagnostico",
        { body: { import_id: (data as Importacao).id } },
      );
      // Não relança: a linha já existe em 'pendente' e o painel mostra
      // "Tentar de novo". Perder o upload por uma falha de rede seria pior.
      if (fnErr) {
        toast.warning("Arquivo enviado, mas a leitura não começou. Use 'Tentar de novo'.");
      }
      return data as Importacao;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: IMPORT_KEY }),
    onError: (err: Error) => toast.error(err.message || "Erro ao importar"),
  });
}

/** Redispara a leitura de um job em 'pendente' ou 'falhou', sem novo upload. */
export function useReprocessarImportacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.functions.invoke("academia-importar-diagnostico", {
        body: { import_id: id },
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: IMPORT_KEY }),
    onError: (err: Error) => toast.error(err.message || "Não consegui reiniciar a leitura"),
  });
}

/**
 * Salva o rascunho editado.
 *
 * Sem toast e sem invalidate: é chamado por autosave a cada ~800 ms de pausa, e
 * um invalidate aqui traria o estado do servidor de volta por cima do que o
 * admin está digitando — exatamente o que o `refetchInterval` desligado evita.
 */
export function useSalvarRascunho() {
  return useMutation({
    mutationFn: async ({ id, rascunho }: { id: string; rascunho: Rascunho }) => {
      const { error } = await academiaTable("diagnostico_importacoes")
        .update({ rascunho })
        .eq("id", id);
      if (error) throw error;
    },
    onError: (err: Error) => toast.error(`Não consegui salvar: ${err.message}`),
  });
}

export interface BlocoAplicado {
  bloco: string;
  titulo: string;
  perguntas: number;
}

/**
 * Aplica a importação.
 *
 * O payload NÃO vai por parâmetro: a RPC lê `coalesce(rascunho, resultado)` da
 * própria linha. Por isso o chamador precisa dar flush no autosave ANTES —
 * senão aplica a versão anterior do rascunho.
 */
export function useAplicarImportacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<BlocoAplicado[]> => {
      const { data, error } = await academiaRpc("aplicar_importacao_diagnostico", {
        p_import_id: id,
      });
      if (error) throw error;
      return (data ?? []) as BlocoAplicado[];
    },
    onSuccess: (blocos) => {
      const perguntas = blocos.reduce((n, b) => n + b.perguntas, 0);
      toast.success(
        `${blocos.length} bloco(s) e ${perguntas} pergunta(s) importados. Revise e publique.`,
      );
      qc.invalidateQueries({ queryKey: IMPORT_KEY });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "diagnostico", "blocos"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao aplicar a importação"),
  });
}

/** Marca como descartada e apaga o PDF — libera o índice de "job em voo". */
export function useDescartarImportacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (imp: Importacao) => {
      const { error } = await academiaTable("diagnostico_importacoes")
        .update({ status: "descartado" })
        .eq("id", imp.id);
      if (error) throw error;
      // Best-effort: falhar aqui não deve travar o descarte — a linha já saiu
      // do caminho e o arquivo órfão custa alguns KB.
      await supabase.storage.from(imp.storage_bucket).remove([imp.storage_path]);
    },
    onSuccess: () => {
      toast.success("Importação descartada");
      qc.invalidateQueries({ queryKey: IMPORT_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao descartar"),
  });
}
