import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";

/**
 * CRUD e reordenação do conteúdo da Academia (admin).
 *
 * Ordenação e exclusão passam por RPC, não por UPDATE/DELETE direto:
 * - reordenar exige renumeração em duas fases (a unique de sort_order é índice
 *   parcial, logo não-deferrável) e cobertura total da lista, para duas abas
 *   abertas não gravarem ordens parciais conflitantes;
 * - excluir precisa decidir entre apagar e ARQUIVAR conforme haja progresso de
 *   aluno vinculado — o histórico não pode ser destruído por uma edição de
 *   catálogo.
 */

const ADMIN_KEY = [ACADEMIA_KEY, "admin", "conteudo"] as const;

export interface AdminAula {
  id: string;
  modulo_id: string;
  title: string;
  description: string | null;
  duration: string | null;
  panda_video_url: string;
  panda_video_id: string | null;
  /** O frame do Panda. Reescrito pelos sincronizadores — não é da equipe. */
  thumbnail_url: string | null;
  /** A capa enviada pela equipe. Tem precedência; ver `lib/academia/capa-aula`. */
  capa_url: string | null;
  sort_order: number;
  is_published: boolean;
}

export interface AdminModulo {
  id: string;
  disciplina_id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  sort_order: number;
  is_published: boolean;
  panda_folder_id: string | null;
  aulas: AdminAula[];
}

/** Catálogo completo (só não-arquivados), na ordem canônica. */
export function useAcademiaConteudo() {
  return useQuery({
    queryKey: ADMIN_KEY,
    queryFn: async (): Promise<AdminModulo[]> => {
      const [modulosRes, aulasRes] = await Promise.all([
        academiaTable("modulos")
          .select(
            "id, disciplina_id, title, subtitle, description, sort_order, is_published, panda_folder_id",
          )
          .is("deleted_at", null)
          .order("sort_order", { ascending: true }),
        academiaTable("aulas")
          .select(
            "id, modulo_id, title, description, duration, panda_video_url, panda_video_id, thumbnail_url, capa_url, sort_order, is_published",
          )
          .is("deleted_at", null)
          .order("sort_order", { ascending: true }),
      ]);
      if (modulosRes.error) throw modulosRes.error;
      if (aulasRes.error) throw aulasRes.error;

      const aulas = (aulasRes.data ?? []) as AdminAula[];
      return ((modulosRes.data ?? []) as Omit<AdminModulo, "aulas">[]).map((m) => ({
        ...m,
        aulas: aulas.filter((a) => a.modulo_id === m.id),
      }));
    },
  });
}

function useInvalidateConteudo() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ADMIN_KEY });
    // A trilha do aluno lê as mesmas tabelas.
    qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "modulos"] });
  };
}

export interface ModuloInput {
  /**
   * OBRIGATÓRIO desde que as disciplinas entraram: a migração
   * `20260822120001_academia_disciplinas` fez o backfill dos módulos que já
   * existiam e depois marcou a coluna como NOT NULL — mas o caminho de criação
   * nunca passou a mandá-la, e todo módulo novo morria em 23502.
   */
  disciplina_id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  is_published: boolean;
  panda_folder_id?: string | null;
}

export function useCreateModulo() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (input: ModuloInput) => {
      // Próxima posição livre DENTRO DA DISCIPLINA. Buracos são possíveis
      // (arquivar não renumera), então usamos max+1 em vez de count.
      //
      // O escopo é a disciplina porque é assim que a unicidade está definida
      // desde a migração das disciplinas:
      // `UNIQUE (disciplina_id, sort_order) WHERE deleted_at IS NULL`. Com o
      // máximo global, um módulo novo na segunda disciplina nasceria com uma
      // ordem alta e arbitrária — não colide, mas deixa a numeração esparsa e
      // sem relação com a posição que ele ocupa na lista.
      const { data: last, error: maxErr } = await academiaTable("modulos")
        .select("sort_order")
        .eq("disciplina_id", input.disciplina_id)
        .is("deleted_at", null)
        .order("sort_order", { ascending: false })
        .limit(1);
      if (maxErr) throw maxErr;
      const nextOrder = ((last?.[0]?.sort_order as number | undefined) ?? -1) + 1;

      const { error } = await academiaTable("modulos").insert({
        ...input,
        sort_order: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Módulo criado");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao criar módulo"),
  });
}

export function useUpdateModulo() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    // `Partial`, e não `ModuloInput` inteiro: editar um módulo não deve exigir
    // `disciplina_id`. Ele já tem a sua, e mandá-la de novo abriria a porta
    // para o formulário mover o módulo de disciplina sem ninguém ter pedido.
    // Espelha o que `useUpdateAula` já fazia.
    mutationFn: async ({ id, ...input }: Partial<ModuloInput> & { id: string }) => {
      const { error } = await academiaTable("modulos").update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Módulo atualizado");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao atualizar módulo"),
  });
}

export function useDeleteModulo() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (moduloId: string): Promise<string> => {
      const { data, error } = await academiaRpc("admin_delete_modulo", {
        p_modulo_id: moduloId,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (resultado) => {
      toast.success(resultado === "archived" ? "Módulo arquivado" : "Módulo excluído");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao excluir módulo"),
  });
}

export interface AulaInput {
  modulo_id: string;
  title: string;
  description?: string | null;
  duration?: string | null;
  panda_video_url: string;
  panda_video_id?: string | null;
  thumbnail_url?: string | null;
  is_published: boolean;
}

export function useCreateAula() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (input: AulaInput) => {
      const { data: last, error: maxErr } = await academiaTable("aulas")
        .select("sort_order")
        .eq("modulo_id", input.modulo_id)
        .is("deleted_at", null)
        .order("sort_order", { ascending: false })
        .limit(1);
      if (maxErr) throw maxErr;
      const nextOrder = ((last?.[0]?.sort_order as number | undefined) ?? -1) + 1;

      const { error } = await academiaTable("aulas").insert({
        ...input,
        sort_order: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Aula adicionada");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao adicionar aula"),
  });
}

export function useUpdateAula() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<AulaInput> & { id: string }) => {
      const { error } = await academiaTable("aulas").update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Aula atualizada");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao atualizar aula"),
  });
}

export function useDeleteAula() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (vars: { aulaId: string; force?: boolean }): Promise<string> => {
      const { data, error } = await academiaRpc("admin_delete_aula", {
        p_aula_id: vars.aulaId,
        p_force: vars.force ?? false,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (resultado) => {
      toast.success(
        resultado === "archived"
          ? "Aula arquivada — o histórico dos alunos foi preservado"
          : "Aula excluída",
      );
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao excluir aula"),
  });
}

export function useReorderModulos() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    // A disciplina vai junto porque a ordem dos módulos é escopada nela desde
    // a migração das disciplinas: `UNIQUE (disciplina_id, sort_order)`. A RPC
    // exigia cobertura GLOBAL e a tela sempre mandou só a lista da disciplina
    // aberta — batia por acidente enquanto existiu uma disciplina só.
    mutationFn: async ({ disciplinaId, ids }: { disciplinaId: string; ids: string[] }) => {
      const { error } = await academiaRpc("reorder_modulos", {
        p_disciplina_id: disciplinaId,
        p_ids: ids,
      });
      if (error) throw error;
    },
    // Sem toast de sucesso: arrastar já dá o feedback visual.
    onSuccess: () => invalidate(),
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao reordenar módulos");
      invalidate();
    },
  });
}

export function useReorderAulas() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (vars: { moduloId: string; ids: string[] }) => {
      const { error } = await academiaRpc("reorder_aulas", {
        p_modulo_id: vars.moduloId,
        p_ids: vars.ids,
      });
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao reordenar aulas");
      invalidate();
    },
  });
}

export function useMoveAula() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (vars: { aulaId: string; targetModuloId: string; newIndex?: number }) => {
      const { error } = await academiaRpc("move_aula", {
        p_aula_id: vars.aulaId,
        p_target_modulo_id: vars.targetModuloId,
        p_new_index: vars.newIndex ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Aula movida");
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao mover aula"),
  });
}

/** Disciplina — o nível acima do módulo, para o admin. */
export interface AdminDisciplina {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  sort_order: number;
  is_published: boolean;
}

export function useAcademiaDisciplinasAdmin() {
  return useQuery({
    queryKey: [...ADMIN_KEY, "disciplinas"],
    queryFn: async (): Promise<AdminDisciplina[]> => {
      const { data, error } = await academiaTable("disciplinas")
        .select("id, title, subtitle, description, sort_order, is_published")
        .is("deleted_at", null)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as AdminDisciplina[];
    },
  });
}

export function useSaveDisciplina() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (input: Partial<AdminDisciplina> & { title: string }) => {
      const { id, ...campos } = input;
      const q = id
        ? academiaTable("disciplinas").update(campos).eq("id", id)
        : academiaTable("disciplinas").insert(campos);
      const { error } = await q;
      if (error) {
        // uq_academia_disciplinas_sort: a ordem é única na lista.
        if ((error as { code?: string }).code === "23505") {
          throw new Error("Já existe uma disciplina nesta posição. Reordene antes.");
        }
        throw error;
      }
    },
    onSuccess: () => {
      invalidate();
      toast.success("Disciplina salva");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar"),
  });
}

export function useReorderDisciplinas() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await academiaRpc("admin_reorder_disciplinas", { p_ids: ids });
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message || "Não foi possível reordenar"),
  });
}

export function useDeleteDisciplina() {
  const invalidate = useInvalidateConteudo();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await academiaRpc("admin_delete_disciplina", { p_disciplina_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Disciplina arquivada");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível excluir"),
  });
}
