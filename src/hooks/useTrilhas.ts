import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

// ── Types ────────────────────────────────────────────────────────

export interface TrilhaMaterial {
  id: string;
  modulo_id: string;
  aula_id: string | null;
  title: string;
  file_path: string;
  file_name: string;
  file_size: number | null;
  mime_type: string;
  sort_order: number;
}

export interface TrilhaAula {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  duration: string | null;
  panda_video_url: string;
  thumbnail_url: string | null;
  sort_order: number;
  created_at: string;
  /** PDFs tied to this specific aula (aula_id set). */
  materiais: TrilhaMaterial[];
}

export interface TrilhaModulo {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  aulas: TrilhaAula[];
  /** Module-level PDFs (aula_id null) — shown in the module view. */
  materiais: TrilhaMaterial[];
}

export interface AulaComment {
  id: string;
  aula_id: string;
  user_id: string;
  content: string;
  created_at: string;
  user_name: string | null;
  avatar_url: string | null;
}

// ── Fetch all modulos + aulas ────────────────────────────────────

export function useTrilhaModulos() {
  return useQuery({
    queryKey: ["trilha-modulos"],
    queryFn: async (): Promise<TrilhaModulo[]> => {
      const { data: modulos, error: modErr } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_modulos")
        .select("*")
        .order("sort_order", { ascending: true });

      if (modErr) throw modErr;

      const { data: aulas, error: aulaErr } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aulas")
        .select("*")
        .order("sort_order", { ascending: true });

      if (aulaErr) throw aulaErr;

      // Non-fatal: if the table isn't there yet (migration not applied) or RLS
      // hides it, degrade to "no materials" instead of breaking the whole page.
      const { data: materiais, error: matErr } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_materiais")
        .select("*")
        .order("sort_order", { ascending: true });

      if (matErr) {
        console.warn("trilha_materiais fetch failed, continuing without materials:", matErr.message);
      }

      const allMateriais = (matErr ? [] : (materiais ?? [])) as TrilhaMaterial[];

      return (modulos as any[]).map((m) => ({
        ...m,
        materiais: allMateriais.filter((mat) => mat.modulo_id === m.id && !mat.aula_id),
        aulas: (aulas as any[])
          .filter((a) => a.module_id === m.id)
          .map((a) => ({
            ...a,
            materiais: allMateriais.filter((mat) => mat.aula_id === a.id),
          })),
      })) as TrilhaModulo[];
    },
  });
}

// ── Likes ────────────────────────────────────────────────────────

interface AulaLikesResult {
  count: number;
  likedByMe: boolean;
}

export function useAulaLikes(aulaId: string | null) {
  const { profile } = useAuthContext();

  return useQuery({
    queryKey: ["trilha-likes", aulaId],
    queryFn: async (): Promise<AulaLikesResult> => {
      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_likes")
        .select("id, user_id")
        .eq("aula_id", aulaId!);

      if (error) throw error;

      const likes = data as { id: string; user_id: string }[];
      return {
        count: likes.length,
        likedByMe: !!profile?.id && likes.some((l) => l.user_id === profile.id),
      };
    },
    enabled: !!aulaId,
  });
}

export function useToggleAulaLike() {
  const { profile } = useAuthContext();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (aulaId: string) => {
      if (!profile?.id) throw new Error("Not authenticated");

      // Check if already liked
      const { data: existing } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_likes")
        .select("id")
        .eq("aula_id", aulaId)
        .eq("user_id", profile.id)
        .maybeSingle();

      if (existing) {
        const { error } = await (supabase as any)
          .schema('vanguard')
          .from("trilha_aula_likes")
          .delete()
          .eq("id", existing.id);
        if (error) throw error;
        return { action: "unliked" as const };
      } else {
        const { error } = await (supabase as any)
          .schema('vanguard')
          .from("trilha_aula_likes")
          .insert({ aula_id: aulaId, user_id: profile.id });
        if (error) throw error;
        return { action: "liked" as const };
      }
    },
    onMutate: async (aulaId) => {
      await qc.cancelQueries({ queryKey: ["trilha-likes", aulaId] });
      const prev = qc.getQueryData<AulaLikesResult>(["trilha-likes", aulaId]);

      if (prev) {
        qc.setQueryData<AulaLikesResult>(["trilha-likes", aulaId], {
          count: prev.likedByMe ? prev.count - 1 : prev.count + 1,
          likedByMe: !prev.likedByMe,
        });
      }
      return { prev };
    },
    onError: (_err, aulaId, context) => {
      if (context?.prev) {
        qc.setQueryData(["trilha-likes", aulaId], context.prev);
      }
    },
    onSettled: (_data, _err, aulaId) => {
      qc.invalidateQueries({ queryKey: ["trilha-likes", aulaId] });
    },
  });
}

// ── Comments ─────────────────────────────────────────────────────

export function useAulaComments(aulaId: string | null) {
  return useQuery({
    queryKey: ["trilha-comments", aulaId],
    queryFn: async (): Promise<AulaComment[]> => {
      const { data: comments, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_comments")
        .select("*")
        .eq("aula_id", aulaId!)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch user profiles for comment authors
      const userIds = [...new Set((comments as any[]).map((c) => c.user_id))];
      if (userIds.length === 0) return [];

      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", userIds);

      const profileMap = new Map(
        (profiles || []).map((p) => [p.id, p])
      );

      return (comments as any[]).map((c) => {
        const prof = profileMap.get(c.user_id);
        return {
          ...c,
          user_name: prof?.full_name || null,
          avatar_url: prof?.avatar_url || null,
        };
      }) as AulaComment[];
    },
    enabled: !!aulaId,
  });
}

export function useAddAulaComment() {
  const { profile } = useAuthContext();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ aulaId, content }: { aulaId: string; content: string }) => {
      if (!profile?.id) throw new Error("Not authenticated");

      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_comments")
        .insert({ aula_id: aulaId, user_id: profile.id, content });

      if (error) throw error;
    },
    onSuccess: (_data, { aulaId }) => {
      qc.invalidateQueries({ queryKey: ["trilha-comments", aulaId] });
    },
  });
}

export function useDeleteAulaComment() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ commentId, aulaId }: { commentId: string; aulaId: string }) => {
      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_comments")
        .delete()
        .eq("id", commentId);

      if (error) throw error;
      return { aulaId };
    },
    onSuccess: (_data, { aulaId }) => {
      qc.invalidateQueries({ queryKey: ["trilha-comments", aulaId] });
    },
  });
}

// ── Questions & Responses ───────────────────────────────────────

export interface TrilhaQuestion {
  id: string;
  aula_id: string;
  text: string;
  input_type: "radio" | "textarea" | "rating";
  config: Record<string, any>;
  order_index: number;
  is_required: boolean;
}

export function useAulaQuestions(aulaId: string | null) {
  return useQuery({
    queryKey: ["trilha-questions", aulaId],
    queryFn: async (): Promise<TrilhaQuestion[]> => {
      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilhas_questions")
        .select("id, aula_id, text, input_type, config, order_index, is_required")
        .eq("aula_id", aulaId!)
        .eq("is_active", true)
        .order("order_index", { ascending: true });

      if (error) throw error;
      return data as TrilhaQuestion[];
    },
    enabled: !!aulaId,
  });
}

export function useAulaResponses(aulaId: string | null) {
  const { profile } = useAuthContext();

  return useQuery({
    queryKey: ["trilha-responses", aulaId, profile?.id],
    queryFn: async (): Promise<Record<string, any>> => {
      const { data: questions } = await (supabase as any)
        .schema('vanguard')
        .from("trilhas_questions")
        .select("id")
        .eq("aula_id", aulaId!)
        .eq("is_active", true);

      if (!questions || questions.length === 0) return {};

      const questionIds = questions.map((q: any) => q.id);
      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilhas_responses")
        .select("question_id, value")
        .in("question_id", questionIds)
        .eq("user_id", profile!.id);

      if (error) throw error;

      const map: Record<string, any> = {};
      for (const r of data as any[]) {
        map[r.question_id] = r.value;
      }
      return map;
    },
    enabled: !!aulaId && !!profile?.id,
  });
}

export function useSaveResponse() {
  const { profile } = useAuthContext();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ questionId, value }: { questionId: string; value: any }) => {
      if (!profile?.id) throw new Error("Not authenticated");

      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilhas_responses")
        .upsert(
          { question_id: questionId, user_id: profile.id, value },
          { onConflict: "question_id,user_id" }
        );

      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["trilha-responses"] });
    },
  });
}

// ── Questions completion check ──────────────────────────────────

/** Returns whether all questions for an aula have been answered (or the aula has no questions). */
export function useAulaQuestionsCompleted(aulaId: string | null) {
  const { data: questions, isLoading: loadingQ } = useAulaQuestions(aulaId);
  const { data: responses, isLoading: loadingR } = useAulaResponses(aulaId);

  const isLoading = loadingQ || loadingR;
  const hasQuestions = !!questions && questions.length > 0;

  const allAnswered = !hasQuestions || (!!responses && questions!.every(
    (q) => responses[q.id] != null && responses[q.id] !== ""
  ));

  return { allAnswered, hasQuestions, isLoading };
}

// ── Completions ─────────────────────────────────────────────────

export function useAulaCompletion(aulaId: string | null) {
  const { profile } = useAuthContext();

  return useQuery({
    queryKey: ["trilha-completion", aulaId, profile?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_completions")
        .select("id")
        .eq("aula_id", aulaId!)
        .eq("user_id", profile!.id)
        .maybeSingle();

      if (error) throw error;
      return { completed: !!data };
    },
    enabled: !!aulaId && !!profile?.id,
  });
}

export function useToggleAulaCompletion() {
  const { profile } = useAuthContext();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (aulaId: string) => {
      if (!profile?.id) throw new Error("Not authenticated");

      const { data: existing } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_completions")
        .select("id")
        .eq("aula_id", aulaId)
        .eq("user_id", profile.id)
        .maybeSingle();

      if (existing) {
        const { error } = await (supabase as any)
          .schema('vanguard')
          .from("trilha_aula_completions")
          .delete()
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any)
          .schema('vanguard')
          .from("trilha_aula_completions")
          .insert({ aula_id: aulaId, user_id: profile.id });
        if (error) throw error;
      }
    },
    onSettled: (_data, _err, aulaId) => {
      qc.invalidateQueries({ queryKey: ["trilha-completion", aulaId] });
      qc.invalidateQueries({ queryKey: ["trilha-completed-aulas"] });
    },
  });
}

/** Insert-only completion — safe to call multiple times (no-op if already completed). */
export function useMarkAulaComplete() {
  const { profile } = useAuthContext();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (aulaId: string) => {
      if (!profile?.id) throw new Error("Not authenticated");

      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_completions")
        .upsert(
          { aula_id: aulaId, user_id: profile.id },
          { onConflict: "aula_id,user_id" }
        );
      if (error) throw error;
    },
    onSettled: (_data, _err, aulaId) => {
      qc.invalidateQueries({ queryKey: ["trilha-completion", aulaId] });
      qc.invalidateQueries({ queryKey: ["trilha-completed-aulas"] });
    },
  });
}

export function useCompletedAulas() {
  const { profile } = useAuthContext();

  return useQuery({
    queryKey: ["trilha-completed-aulas", profile?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_completions")
        .select("aula_id")
        .eq("user_id", profile!.id);

      if (error) throw error;
      return new Set((data as { aula_id: string }[]).map((d) => d.aula_id));
    },
    enabled: !!profile?.id,
  });
}

// ── Sequential lock helper ──────────────────────────────────────

export interface FlatAula extends TrilhaAula {
  moduloId: string;
}

export interface AulaLockStatus {
  flatAulas: FlatAula[];
  firstIncompleteIndex: number;
  isUnlocked: (aulaId: string) => boolean;
}

/**
 * Computes strict-sequential lock status for the aulas of a single program.
 *
 * An aula is unlocked iff:
 *   - it has already been completed, OR
 *   - it is the first incomplete aula in the flat sequence (the "next" one)
 *
 * Every aula after the first incomplete one stays locked. Modulos are
 * traversed in their original order (already sort_order-sorted upstream)
 * so the lock advances naturally across module boundaries.
 */
export function buildAulaLockStatus(
  modulos: TrilhaModulo[],
  completedIds: Set<string> | undefined,
): AulaLockStatus {
  const flatAulas: FlatAula[] = modulos.flatMap((m) =>
    m.aulas.map((a) => ({ ...a, moduloId: m.id })),
  );
  const completed = completedIds ?? new Set<string>();
  const firstIncompleteIndex = flatAulas.findIndex((a) => !completed.has(a.id));
  const isUnlocked = (aulaId: string): boolean => {
    if (completed.has(aulaId)) return true;
    if (firstIncompleteIndex === -1) return true; // all completed
    return flatAulas[firstIncompleteIndex]?.id === aulaId;
  };
  return { flatAulas, firstIncompleteIndex, isUnlocked };
}

// ── Ratings ─────────────────────────────────────────────────────

export function useAulaRating(aulaId: string | null) {
  const { profile } = useAuthContext();

  return useQuery({
    queryKey: ["trilha-rating", aulaId, profile?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_ratings")
        .select("rating")
        .eq("aula_id", aulaId!)
        .eq("user_id", profile!.id)
        .maybeSingle();

      if (error) throw error;
      return { rating: (data?.rating as number) ?? null };
    },
    enabled: !!aulaId && !!profile?.id,
  });
}

export function useSetAulaRating() {
  const { profile } = useAuthContext();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async ({ aulaId, rating }: { aulaId: string; rating: number }) => {
      if (!profile?.id) throw new Error("Not authenticated");

      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_ratings")
        .upsert(
          { aula_id: aulaId, user_id: profile.id, rating },
          { onConflict: "aula_id,user_id" }
        );

      if (error) throw error;
    },
    onSettled: (_data, _err, variables) => {
      qc.invalidateQueries({ queryKey: ["trilha-rating", variables?.aulaId] });
    },
  });
}

// ── Video progress (% assistido) ────────────────────────────────

interface VideoProgressUpdate {
  percent: number;
  reached_50?: boolean;
  reached_100?: boolean;
}

export function useUpdateAulaVideoProgress() {
  const { profile } = useAuthContext();

  return useMutation({
    mutationFn: async ({ aulaId, percent, reached_50, reached_100 }: VideoProgressUpdate & { aulaId: string }) => {
      if (!profile?.id) return;

      const clamped = Math.max(0, Math.min(100, Math.round(percent)));

      const { error } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aula_video_progress")
        .upsert(
          {
            aula_id: aulaId,
            user_id: profile.id,
            percent_watched: clamped,
            reached_50: reached_50 ?? clamped >= 50,
            reached_100: reached_100 ?? clamped >= 95,
            last_updated_at: new Date().toISOString(),
          },
          { onConflict: "aula_id,user_id" }
        );

      if (error) throw error;
    },
  });
}

