import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";
import { capaDaAula } from "@/lib/academia/capa-aula";
import type { TrilhaAula, TrilhaMaterial, TrilhaModulo } from "@/hooks/useTrilhas";

/**
 * Trilha da Academia do Gestor.
 *
 * Reaproveita os TIPOS das Trilhas do Vanguard (TrilhaModulo/TrilhaAula) para
 * poder montar os mesmos componentes de apresentação, mas o acesso a dados é
 * todo próprio: schema `academia`, escrita só por RPC.
 *
 * A diferença que importa: o desbloqueio NÃO é recalculado no cliente. A ordem
 * canônica vem da view `academia.aulas_ordenadas` (ordem_global) e as RPCs
 * revalidam no servidor. No Vanguard, `buildAulaLockStatus` decide sozinho no
 * browser — e `trilha_aulas` tem SELECT USING(true), então a trilha é pulável
 * por quem abrir o devtools.
 */

export interface AcademiaAula extends TrilhaAula {
  /** Posição na sequência global (1-based), vinda de academia.aulas_ordenadas. */
  ordemGlobal: number;
}

export interface AcademiaModulo extends TrilhaModulo {
  aulas: AcademiaAula[];
  subtitle: string | null;
  disciplina_id: string;
}

/** O nível acima do módulo. Uma disciplina reúne módulos e fecha com prova. */
export interface AcademiaDisciplina {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  sort_order: number;
  modulos: AcademiaModulo[];
}

interface AulaRow {
  id: string;
  modulo_id: string;
  title: string;
  description: string | null;
  duration: string | null;
  panda_video_url: string;
  thumbnail_url: string | null;
  capa_url: string | null;
  sort_order: number;
  created_at: string;
}

interface ModuloRow {
  id: string;
  disciplina_id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  sort_order: number;
  created_at: string;
}

interface DisciplinaRow {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  sort_order: number;
}

interface MaterialRow extends TrilhaMaterial {
  kind: string;
}

/**
 * A árvore do curso: disciplinas → módulos → aulas, já na ordem canônica.
 *
 * Devolve DISCIPLINAS, e não mais módulos soltos: com três níveis, achatar aqui
 * obrigaria cada tela a remontar a hierarquia — e duas remontagens divergem.
 * Quem só precisa dos módulos usa `modulosDe()`.
 */
export function useAcademiaDisciplinas() {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "disciplinas"],
    queryFn: async (): Promise<AcademiaDisciplina[]> => {
      const [modulosRes, aulasRes, materiaisRes, ordemRes, disciplinasRes] = await Promise.all([
        academiaTable("modulos")
          .select("id, disciplina_id, title, subtitle, description, sort_order, created_at")
          .is("deleted_at", null)
          .order("sort_order", { ascending: true }),
        academiaTable("aulas")
          .select(
            "id, modulo_id, title, description, duration, panda_video_url, thumbnail_url, capa_url, sort_order, created_at",
          )
          .is("deleted_at", null)
          .order("sort_order", { ascending: true }),
        academiaTable("materiais")
          .select(
            "id, modulo_id, aula_id, kind, title, file_path, file_name, file_size, mime_type, sort_order",
          )
          .order("sort_order", { ascending: true }),
        academiaTable("aulas_ordenadas").select("aula_id, ordem_global"),
        academiaTable("disciplinas")
          .select("id, title, subtitle, description, sort_order")
          .is("deleted_at", null)
          .order("sort_order", { ascending: true }),
      ]);

      for (const res of [modulosRes, aulasRes, materiaisRes, ordemRes, disciplinasRes]) {
        if (res.error) throw res.error;
      }

      const ordemPorAula = new Map<string, number>(
        ((ordemRes.data ?? []) as { aula_id: string; ordem_global: number }[]).map((o) => [
          o.aula_id,
          Number(o.ordem_global),
        ]),
      );
      const materiais = (materiaisRes.data ?? []) as MaterialRow[];

      const aulas: AcademiaAula[] = ((aulasRes.data ?? []) as AulaRow[]).map((a) => ({
        id: a.id,
        // Os componentes compartilhados leem `module_id` (nome do Vanguard).
        module_id: a.modulo_id,
        title: a.title,
        description: a.description,
        duration: a.duration,
        panda_video_url: a.panda_video_url,
        // A precedência mora em `capa-aula.ts`, e não aqui, porque a tela do
        // admin resolve a mesma coisa: se cada lado decidir por conta própria, a
        // equipe troca a capa, vê a nova no admin, e o aluno segue com a antiga.
        thumbnail_url: capaDaAula(a),
        sort_order: a.sort_order,
        created_at: a.created_at,
        materiais: materiais.filter((m) => m.aula_id === a.id),
        ordemGlobal: ordemPorAula.get(a.id) ?? Number.MAX_SAFE_INTEGER,
      }));

      const modulos: AcademiaModulo[] = ((modulosRes.data ?? []) as ModuloRow[]).map((m) => ({
        id: m.id,
        disciplina_id: m.disciplina_id,
        title: m.title,
        subtitle: m.subtitle,
        description: m.description,
        sort_order: m.sort_order,
        created_at: m.created_at,
        aulas: aulas
          .filter((a) => a.module_id === m.id)
          .sort((x, y) => x.ordemGlobal - y.ordemGlobal),
        materiais: materiais.filter((mat) => mat.modulo_id === m.id && mat.aula_id === null),
      }));

      return ((disciplinasRes.data ?? []) as DisciplinaRow[]).map((d) => ({
        id: d.id,
        title: d.title,
        subtitle: d.subtitle,
        description: d.description,
        sort_order: d.sort_order,
        modulos: modulos
          .filter((m) => m.disciplina_id === d.id)
          .sort((x, y) => x.sort_order - y.sort_order),
      }));
    },
  });
}

/** Só os módulos, achatados — para quem não precisa da árvore. */
export function modulosDe(disciplinas: AcademiaDisciplina[] | undefined): AcademiaModulo[] {
  return (disciplinas ?? []).flatMap((d) => d.modulos);
}

/** Garante a matrícula do aluno no primeiro acesso. Idempotente. */
export function useEnsureMatricula() {
  const { profile, isStaff } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "matricula", profile?.id],
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await academiaRpc("ensure_matricula");
      if (error) {
        // Staff entra na Academia sem matrícula (não é aluno) — não é erro.
        if (isStaff) return null;
        throw error;
      }
      return (data as string) ?? null;
    },
    enabled: !!profile?.id,
    retry: false,
    staleTime: Infinity,
  });
}

export function useAcademiaCompletedAulas() {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "completions", profile?.id],
    queryFn: async (): Promise<Set<string>> => {
      // `.eq("user_id", ...)` não é redundante com a RLS: a policy permite
      // `is_staff()`, porque a equipe precisa ler o progresso dos alunos para
      // acompanhar. Sem filtro, quem é do time via a tela do ALUNO enxergava o
      // progresso somado de todo mundo. RLS diz o que PODE ser lido; a consulta
      // diz de quem é o dado pedido.
      const { data, error } = await academiaTable("aula_completions")
        .select("aula_id")
        .eq("user_id", profile!.id);
      if (error) throw error;
      return new Set(((data ?? []) as { aula_id: string }[]).map((d) => d.aula_id));
    },
    enabled: !!profile?.id,
  });
}

export function useAcademiaVideoProgress() {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "video-progress", profile?.id],
    queryFn: async (): Promise<Map<string, number>> => {
      // `.eq("user_id", ...)` não é redundante com a RLS: a policy permite
      // `is_staff()`, porque a equipe precisa ler o progresso dos alunos para
      // acompanhar. Sem filtro, quem é do time via a tela do ALUNO enxergava o
      // progresso somado de todo mundo. RLS diz o que PODE ser lido; a consulta
      // diz de quem é o dado pedido.
      const { data, error } = await academiaTable("aula_video_progress")
        .select("aula_id, percent_watched")
        .eq("user_id", profile!.id);
      if (error) throw error;
      return new Map(
        ((data ?? []) as { aula_id: string; percent_watched: number }[]).map((p) => [
          p.aula_id,
          p.percent_watched,
        ]),
      );
    },
    enabled: !!profile?.id,
  });
}

export function useAcademiaUpdateVideoProgress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { aulaId: string; percent: number; positionSeconds: number }) => {
      const { error } = await academiaRpc("upsert_video_progress", {
        p_aula_id: vars.aulaId,
        p_percent: Math.round(vars.percent),
        p_position_seconds: Math.round(vars.positionSeconds),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "video-progress"] });
    },
  });
}

export function useAcademiaMarkAulaComplete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (aulaId: string) => {
      const { error } = await academiaRpc("mark_aula_complete", { p_aula_id: aulaId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "completions"] });
      // Concluir uma aula abre a próxima, e quem sabe disso é o MAPA do
      // servidor. Sem invalidar, o cadeado da aula seguinte só cairia no
      // próximo foco da janela — e até lá "Próxima aula" recusa o clique de
      // quem acabou de terminar o vídeo.
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "mapa-liberacao"] });
    },
  });
}

export interface AcademiaLockStatus {
  /** Aulas publicadas na ordem canônica do servidor. */
  flatAulas: AcademiaAula[];
  isUnlocked: (aulaId: string) => boolean;
  /** Por que está trancado — vem do servidor, para o cadeado explicar. */
  motivo: (id: string) => string | null;
  moduloLiberado: (moduloId: string) => boolean;
  moduloVencido: (moduloId: string) => boolean;
  disciplinaLiberada: (disciplinaId: string) => boolean;
  disciplinaVencida: (disciplinaId: string) => boolean;
  /** Próxima aula a assistir, ou null quando a trilha acabou. */
  proximaAula: AcademiaAula | null;
}

export interface LinhaDoMapa {
  tipo: "disciplina" | "modulo" | "aula";
  id: string;
  liberado: boolean;
  vencido: boolean;
  motivo: string | null;
}

/**
 * O mapa de liberação, direto do servidor.
 *
 * Antes o front decidia o cadeado sozinho, numa linha: `concluída || é a
 * próxima`. Isso bastava enquanto a regra era só sequencial. Agora prova de
 * módulo e de disciplina entram na conta, e manter a regra em dois lugares —
 * SQL e TypeScript — garante que um dia eles discordem. A divergência aparece
 * do pior jeito: o cadeado abre na tela, o aluno clica, o servidor recusa.
 */
export function useMapaLiberacao() {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "mapa-liberacao"],
    queryFn: async (): Promise<LinhaDoMapa[]> => {
      const { data, error } = await academiaRpc("meu_mapa_liberacao");
      if (error) throw error;
      return (data ?? []) as LinhaDoMapa[];
    },
  });
}

/**
 * Monta o estado de cadeado da tela a partir do MAPA DO SERVIDOR.
 *
 * A função não decide mais nada sobre liberação — ela indexa o que o servidor
 * respondeu e devolve consultas baratas. Enquanto o mapa não chega, tudo fica
 * trancado: mostrar aberto e descobrir depois que estava fechado é pior do que
 * um segundo de cadeado.
 *
 * `proximaAula` continua sendo calculado aqui porque é pergunta de navegação
 * ("onde eu parei"), não de permissão: é a primeira aula liberada e não
 * concluída.
 */
export function buildAcademiaLockStatus(
  modulos: AcademiaModulo[] | undefined,
  completedIds: Set<string> | undefined,
  mapa: LinhaDoMapa[] | undefined,
): AcademiaLockStatus {
  const flatAulas = (modulos ?? [])
    .flatMap((m) => m.aulas)
    .sort((a, b) => a.ordemGlobal - b.ordemGlobal);
  const completed = completedIds ?? new Set<string>();

  const porId = new Map((mapa ?? []).map((l) => [l.id, l]));
  const liberado = (id: string) => porId.get(id)?.liberado === true;
  const vencido = (id: string) => porId.get(id)?.vencido === true;

  const proximaAula =
    flatAulas.find((a) => liberado(a.id) && !completed.has(a.id)) ?? null;

  return {
    flatAulas,
    proximaAula,
    isUnlocked: (aulaId: string) => liberado(aulaId),
    motivo: (id: string) => porId.get(id)?.motivo ?? null,
    moduloLiberado: liberado,
    moduloVencido: vencido,
    disciplinaLiberada: liberado,
    disciplinaVencida: vencido,
  };
}
