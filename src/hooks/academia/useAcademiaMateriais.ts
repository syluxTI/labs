import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";

/**
 * Materiais de apoio: planilha modelo, livro didático, gabarito.
 *
 * A tabela existe desde o Bloco 1 e o aluno já lê e baixa (`MaterialsList`,
 * compartilhado com o Vanguard) — o que não existia era como SUBIR.
 */

export const ACADEMIA_MATERIALS_BUCKET = "academia-materiais";

export type MaterialKind = "pratico" | "livro" | "apoio" | "gabarito";

export const MATERIAL_KIND_LABELS: Record<MaterialKind, string> = {
  pratico: "Material prático",
  livro: "Livro didático",
  apoio: "Material de apoio",
  gabarito: "Gabarito (só admin)",
};

export interface Material {
  id: string;
  modulo_id: string;
  aula_id: string | null;
  kind: MaterialKind;
  title: string;
  file_path: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
  sort_order: number;
  is_published: boolean;
}

const MAT_KEY = [ACADEMIA_KEY, "materiais"] as const;

/** Todos os materiais. O admin enxerga tudo pela RLS; o filtro por escopo é do chamador. */
export function useMateriais() {
  return useQuery({
    queryKey: MAT_KEY,
    queryFn: async (): Promise<Material[]> => {
      const { data, error } = await academiaTable("materiais")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Material[];
    },
  });
}

export interface UploadMaterialInput {
  file: File;
  title: string;
  kind: MaterialKind;
  moduloId: string;
  /** Null = material do módulo; preenchido = material daquela aula. */
  aulaId: string | null;
  isPublished: boolean;
}

/**
 * Sobe o arquivo e cria a linha.
 *
 * Nesta ordem, e não o contrário: linha sem arquivo é um download quebrado na
 * tela do aluno; arquivo sem linha é lixo invisível de alguns KB. Como a policy
 * de leitura do bucket agora exige um material visível apontando para o objeto
 * (migração 20260812190000), arquivo órfão também não é legível por ninguém.
 */
export function useUploadMaterial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: UploadMaterialInput) => {
      const ext = input.file.name.split(".").pop()?.toLowerCase() ?? "bin";
      // Caminho próprio: o nome original traz acento e espaço, que o Storage
      // rejeita ou escapa de formas surpreendentes. O nome de verdade fica em
      // `file_name` e é o que o aluno recebe ao baixar.
      const path = `modulos/${input.moduloId}/${crypto.randomUUID()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from(ACADEMIA_MATERIALS_BUCKET)
        .upload(path, input.file, { contentType: input.file.type || undefined });
      if (upErr) {
        // O bucket tem lista branca de mime types; a mensagem crua ("mime type
        // ... is not supported") não diz o que fazer.
        if (/mime/i.test(upErr.message)) {
          throw new Error(
            `Tipo de arquivo não aceito (${input.file.type || "desconhecido"}). ` +
              "Use PDF, ePub, Office, CSV, PNG, JPG ou ZIP.",
          );
        }
        throw new Error(`Falha ao subir o arquivo: ${upErr.message}`);
      }

      const { data: userRes } = await supabase.auth.getUser();
      const irmaos = await academiaTable("materiais")
        .select("sort_order")
        .eq("modulo_id", input.moduloId)
        .order("sort_order", { ascending: false })
        .limit(1);
      const proximo = ((irmaos.data?.[0]?.sort_order as number | undefined) ?? -1) + 1;

      const { error } = await academiaTable("materiais").insert({
        modulo_id: input.moduloId,
        aula_id: input.aulaId,
        kind: input.kind,
        title: input.title.trim(),
        file_path: path,
        file_name: input.file.name,
        file_size: input.file.size,
        mime_type: input.file.type || null,
        sort_order: proximo,
        is_published: input.isPublished,
        created_by: userRes?.user?.id ?? null,
      });
      if (error) {
        // Não deixa o arquivo para trás se a linha falhou.
        await supabase.storage.from(ACADEMIA_MATERIALS_BUCKET).remove([path]);
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Material adicionado");
      qc.invalidateQueries({ queryKey: MAT_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao subir material"),
  });
}

/** Edita os metadados. Trocar o arquivo é excluir e subir de novo. */
export function useUpdateMaterial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...campos
    }: { id: string } & Partial<Pick<Material, "title" | "kind" | "is_published" | "aula_id">>) => {
      const { error } = await academiaTable("materiais").update(campos).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: MAT_KEY }),
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar"),
  });
}

export function useReorderMateriais() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await academiaRpc("admin_reorder_materiais", { p_ids: ids });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: MAT_KEY }),
    onError: (err: Error) => toast.error(err.message || "Erro ao reordenar"),
  });
}

/**
 * Exclui a linha e o arquivo.
 *
 * A RPC devolve o caminho para o cliente apagar o objeto — sem isso o arquivo
 * ficaria no bucket para sempre, consumindo espaço sem nada apontando para ele.
 */
export function useDeleteMaterial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await academiaRpc("admin_delete_material", { p_id: id });
      if (error) throw error;
      if (typeof data === "string" && data) {
        await supabase.storage.from(ACADEMIA_MATERIALS_BUCKET).remove([data]);
      }
    },
    onSuccess: () => {
      toast.success("Material excluído");
      qc.invalidateQueries({ queryKey: MAT_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao excluir"),
  });
}
