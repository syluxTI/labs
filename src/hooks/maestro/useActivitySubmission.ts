import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroOwnership } from './useMaestroOwnership';
import { useMaestroRole } from './useMaestroRole';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';
import { useMyRetryBonus } from './useMyRetryBonus';

export interface ActivitySubmissionRow<TInput = unknown, TOutput = unknown> {
  id: string;
  user_id: string;
  activity_key: string;
  day: number;
  bloco_id: number;
  input: TInput;
  output: TOutput;
  model: string | null;
  created_at: string;
  // Optional: only background-generated capstones (Playbook/Planejamento) use
  // these; rows predating the status migration won't carry them either.
  status?: 'generating' | 'completed' | 'failed';
  error_message?: string | null;
}

/**
 * Where the missing data should come from. The activity component renders a
 * different CTA per `kind`:
 *   - `activity`: a "Complete X" button that navigates to the upstream
 *     activity at `path` (preferred — gives the student the full guided
 *     experience for that field).
 *   - `profile` (or absent): an inline input so the student can quick-fill
 *     and retry without leaving.
 */
export type MissingPrereqSource =
  | { kind: 'activity'; activity_key: string; label: string; path: string }
  | { kind: 'profile' };

export interface MissingPrereq {
  field: string;
  label: string;
  placeholder?: string;
  source?: MissingPrereqSource;
}

/**
 * An Error thrown from a Maestro activity submission. `userFacing` marks
 * errors that represent expected user states (missing profile fields,
 * incomplete prerequisites, validation failures) — these should be shown to
 * the user as guidance and NOT reported to Sentry. `missingPrereqs` is
 * populated when the edge function reports specific fields that the user
 * needs to fill in inline.
 */
export class ActivitySubmissionError extends Error {
  status?: number;
  userFacing?: boolean;
  code?: string;
  missingPrereqs?: MissingPrereq[];
  constructor(message: string, opts: { status?: number; userFacing?: boolean; code?: string } = {}) {
    super(message);
    this.name = 'ActivitySubmissionError';
    this.status = opts.status;
    this.userFacing = opts.userFacing;
    this.code = opts.code;
  }
}

const ATTEMPT_LIMIT_MESSAGE = 'Você atingiu o limite de tentativas desta atividade.';

/**
 * Pull the JSON body off a Supabase FunctionsHttpError so the user sees the
 * actual server message (e.g. "Complete seu perfil antes de rodar...") instead
 * of the generic "Edge Function returned a non-2xx status code". Also lifts
 * any `missing_prereqs` array onto the wrapped error so UIs can render
 * inline prereq prompts.
 */
async function unwrapEdgeError(error: unknown): Promise<ActivitySubmissionError> {
  const ctx = (error as { context?: { json?: () => Promise<unknown>; status?: number } } | null)?.context;
  let bodyMessage: string | undefined;
  let missingPrereqs: MissingPrereq[] | undefined;
  const status: number | undefined = ctx?.status;
  try {
    if (ctx?.json) {
      const body = (await ctx.json()) as { error?: unknown; missing_prereqs?: unknown } | null;
      if (body && typeof body.error === 'string') bodyMessage = body.error;
      if (body && Array.isArray(body.missing_prereqs)) {
        missingPrereqs = (body.missing_prereqs as unknown[])
          .filter((p): p is Record<string, unknown> => p !== null && typeof p === 'object')
          .map((p): MissingPrereq => {
            const source = p.source as Record<string, unknown> | undefined;
            let parsedSource: MissingPrereqSource | undefined;
            if (source && source.kind === 'activity'
              && typeof source.activity_key === 'string'
              && typeof source.label === 'string'
              && typeof source.path === 'string'
            ) {
              parsedSource = {
                kind: 'activity',
                activity_key: source.activity_key,
                label: source.label,
                path: source.path,
              };
            } else if (source && source.kind === 'profile') {
              parsedSource = { kind: 'profile' };
            }
            return {
              field: typeof p.field === 'string' ? p.field : '',
              label: typeof p.label === 'string' ? p.label : '',
              placeholder: typeof p.placeholder === 'string' ? p.placeholder : undefined,
              source: parsedSource,
            };
          })
          .filter((p) => p.field && p.label);
      }
    }
  } catch {
    // body wasn't JSON — fall through to the generic message
  }
  const fallback = error instanceof Error ? error.message : String(error);
  const message = bodyMessage ?? fallback;
  // O trigger maestro.enforce_attempt_limit (BRL-318) aborta o INSERT com a
  // mensagem estável 'attempt_limit_reached' — o client normalmente nem
  // oferece o submit nesse estado, então chegar aqui é burla ou caches
  // dessincronizados; mostra o aviso amigável e não reporta ao Sentry.
  if (/attempt_limit_reached/i.test(message)) {
    return new ActivitySubmissionError(ATTEMPT_LIMIT_MESSAGE, {
      status,
      userFacing: true,
      code: 'attempt_limit_reached',
    });
  }
  // userFacing = the UI already shows an actionable message and the mutation
  // surfaces a retry CTA, so the error doesn't need to land in Sentry as a bug.
  // - 4xx: user input / prerequisite issues
  // - 504: AI timeout — edge functions return a friendly Portuguese message
  // - no status + "Failed to send a request": offline / network blip
  const isNetworkBlip = status === undefined && /Failed to send a request/i.test(message);
  const userFacing =
    (typeof status === 'number' && status >= 400 && status < 500) ||
    status === 504 ||
    isNetworkBlip;
  const wrapped = new ActivitySubmissionError(message, { status, userFacing });
  if (missingPrereqs && missingPrereqs.length > 0) {
    wrapped.missingPrereqs = missingPrereqs;
  }
  return wrapped;
}

type EdgeOptions = {
  /** Edge function to invoke on submit (must return `{ submission: Row }`). */
  functionName: string;
  /**
   * The edge function responds 202 with a `status: 'generating'` placeholder
   * row and finishes the generation server-side (EdgeRuntime.waitUntil). The
   * hook then polls `latest` until the row flips to completed/failed, so the
   * generation survives the user navigating away mid-run (BRL-278). Only the
   * Playbook/Planejamento capstones opt in.
   */
  background?: boolean;
  compute?: never;
  day?: never;
  bloco_id?: never;
};

type ComputeOptions<TInput, TOutput> = {
  /** Synchronous (or async) function that produces output from input — no edge/AI call. */
  compute: (input: TInput) => TOutput | Promise<TOutput>;
  /** Required when using `compute` so the row metadata is complete. */
  day: number;
  bloco_id: number;
  functionName?: never;
  background?: never;
};

/**
 * Which business/product this submission belongs to. Set by the caller for
 * scope-tagged activities (see maestro.activity_definitions.scope):
 *   - `businessId` for business-scoped activities (e.g. mission, ICP-by-business)
 *   - `productId`  for product-scoped activities  (e.g. ICP, offer, jornada)
 *   - undefined / both empty for user-scoped activities and event users
 *
 * The hook's `latest` and `attempts` queries scope to the same target so a
 * paid user with two products sees independent submission history per
 * product. For compute-mode submissions the target columns are written
 * directly; for edge-function mode they're forwarded in the request body so
 * the edge function can persist them server-side.
 */
export type SubmissionTarget = {
  /** Desde BRL-295 carrega um id de EMPRESA (shared.companies) e persiste em
   *  activity_submissions.company_id — o nome ficou pela inércia dos ~60
   *  consumidores de useScopedSubmissionTarget. */
  businessId?: string | null;
  productId?: string | null;
};

export type UseActivitySubmissionOptions<TInput, TOutput> =
  | (EdgeOptions & { target?: SubmissionTarget })
  | (ComputeOptions<TInput, TOutput> & { target?: SubmissionTarget });

/**
 * Generic hook for any Turbo activity that persists one submission per
 * attempt into `maestro.activity_submissions`. Supports two modes:
 *  - Edge-function mode (`functionName`) — the function composes the
 *    output (typically via Claude) and inserts the row server-side.
 *  - Direct mode (`compute`) — the hook computes output on the client
 *    and writes the row directly via the maestro client (RLS enforces
 *    user_id). Use for deterministic/no-AI activities.
 */
export function useActivitySubmission<TInput = Record<string, unknown>, TOutput = unknown>(
  activityKey: string,
  options: UseActivitySubmissionOptions<TInput, TOutput>,
) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  // Workspace compartilhado (BRL-223 Fase 2b): sócios veem e continuam a
  // submissão mais recente uns dos outros. As LEITURAS abrangem o workspace;
  // o INSERT continua com user_id = quem submete.
  const { memberIds } = useMaestroWorkspaceMembers();
  const target = options.target;
  const targetTag = target?.productId ?? target?.businessId ?? null;
  const queryKey = ['maestro-activity-submission', activityKey, user?.id, targetTag, memberIds];
  const countKey = ['maestro-activity-submission-count', activityKey, user?.id, targetTag, memberIds];
  const isBackground = options.background === true;

  const latest = useQuery({
    queryKey,
    enabled: !!user,
    // Background generations only exist as a DB row (status='generating'), so
    // poll until the edge function flips it to completed/failed. Non-background
    // activities keep refetchInterval undefined — no behavior change.
    refetchInterval: isBackground
      ? (query) =>
          (query.state.data as ActivitySubmissionRow<TInput, TOutput> | null | undefined)?.status ===
          'generating'
            ? 2500
            : false
      : undefined,
    queryFn: async (): Promise<ActivitySubmissionRow<TInput, TOutput> | null> => {
      let q = maestroClient
        .from('activity_submissions')
        .select('*')
        .eq('activity_key', activityKey)
        .in('user_id', memberIds)
        // BRL-340: a linha de skip ("não possuo esses dados") mora na mesma
        // tabela, mas NÃO é uma resposta — sem este filtro ela viraria o
        // `latest` de toda atividade (é sempre a mais recente) e os componentes
        // renderizariam {skipped:true} como se fosse o resultado da IA. Quem
        // precisa saber do skip usa useActivitySkip.
        .neq('status', 'skipped');
      if (target?.productId) q = q.eq('product_id', target.productId);
      if (target?.businessId) q = q.eq('company_id', target.businessId);
      const { data, error } = await q
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as ActivitySubmissionRow<TInput, TOutput>) ?? null;
    },
  });

  // Separate count query — lets us cap retries without pulling the full
  // submission history. `head: true` skips returning the rows themselves.
  const attempts = useQuery({
    queryKey: countKey,
    enabled: !!user,
    queryFn: async (): Promise<number> => {
      let q = maestroClient
        .from('activity_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('activity_key', activityKey)
        .in('user_id', memberIds)
        // Only finished documents burn an attempt — a background generation
        // that is still running or failed must not consume the student's cap
        // (event users only get 1). Synchronous activities always insert with
        // the default 'completed', so this filter is a no-op for them.
        .eq('status', 'completed');
      if (target?.productId) q = q.eq('product_id', target.productId);
      if (target?.businessId) q = q.eq('company_id', target.businessId);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    },
  });

  const submit = useMutation({
    mutationFn: async (input: TInput): Promise<ActivitySubmissionRow<TInput, TOutput>> => {
      if ('compute' in options && options.compute) {
        const output = await options.compute(input);
        const insertPayload: Record<string, unknown> = {
          user_id: user!.id,
          activity_key: activityKey,
          day: options.day,
          bloco_id: options.bloco_id,
          input: input as unknown as Record<string, unknown>,
          output: output as unknown as Record<string, unknown>,
          model: null,
        };
        if (target?.businessId) insertPayload.company_id = target.businessId;
        if (target?.productId) insertPayload.product_id = target.productId;
        // Cast through `never` because the generated maestro types may not
        // yet include the new business_id/product_id columns until db:types
        // regenerates after the migration deploys.
        const { data, error } = await maestroClient
          .from('activity_submissions')
          .insert(insertPayload as never)
          .select()
          .single();
        if (error) {
          // Insert direto (sem edge function): o erro do trigger de cap
          // (BRL-318) chega como mensagem crua do PostgREST.
          if (/attempt_limit_reached/i.test(error.message ?? '')) {
            throw new ActivitySubmissionError(ATTEMPT_LIMIT_MESSAGE, {
              userFacing: true,
              code: 'attempt_limit_reached',
            });
          }
          throw error;
        }
        return data as unknown as ActivitySubmissionRow<TInput, TOutput>;
      }

      // Edge-function path. Scope target is forwarded in the body; the edge
      // function decides whether to persist it (existing functions ignore
      // unknown keys, so this is safe to roll out without per-function edits).
      const body: Record<string, unknown> = { ...(input as Record<string, unknown>) };
      if (target?.businessId) body._company_id = target.businessId;
      if (target?.productId) body._product_id = target.productId;

      let { data, error } = await supabase.functions.invoke(options.functionName!, {
        body,
      });

      // Slow activities (the student spends several minutes composing 9-field
      // mappings, mission statements, etc.) or a backgrounded tab can let the
      // 1h access token expire before submit fires. The auto-refresh timer may
      // not have run, so `invoke` ships a stale JWT and the edge function's
      // `getUser()` rejects it with a 401 — surfacing as a confusing failure
      // that loses the student's work. Force one token refresh and retry on
      // 401 before giving up. (`FunctionsHttpError.context` is the Response.)
      const status = (error as { context?: { status?: number } } | null)?.context?.status;
      if (error && status === 401) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (!refreshed?.session) {
          // The refresh token is dead too — the student is genuinely logged
          // out. Surface a friendly, actionable message (userFacing, so it
          // doesn't hit Sentry) instead of the raw "Unauthorized" from the
          // edge function.
          throw new ActivitySubmissionError(
            'Sua sessão expirou. Faça login novamente para enviar sua resposta.',
            { status: 401, userFacing: true },
          );
        }
        ({ data, error } = await supabase.functions.invoke(options.functionName!, {
          body,
        }));
        // Refresh succeeded but the retry still 401'd — same friendly message.
        const retryStatus = (error as { context?: { status?: number } } | null)?.context?.status;
        if (error && retryStatus === 401) {
          throw new ActivitySubmissionError(
            'Sua sessão expirou. Faça login novamente para enviar sua resposta.',
            { status: 401, userFacing: true },
          );
        }
      }

      if (error) throw await unwrapEdgeError(error);
      if (!data?.submission) throw new ActivitySubmissionError('Edge function returned no submission');
      return data.submission as ActivitySubmissionRow<TInput, TOutput>;
    },
    onSuccess: (row) => {
      queryClient.setQueryData(queryKey, row);
      queryClient.invalidateQueries({ queryKey: countKey });
      // Bust the sidebar's completion cache so the check-mark appears immediately.
      queryClient.invalidateQueries({ queryKey: ['maestro-completed-activities', user?.id] });
      // Bust the profile context cache so downstream activities see any newly
      // produced fields (e.g., Posicionamento writing `para` → publico) the
      // moment the student returns to them, instead of waiting on staleTime.
      queryClient.invalidateQueries({ queryKey: ['maestro-profile-context', user?.id] });
    },
  });

  // Background generations complete server-side while the user may be on any
  // screen, so the mutation's onSuccess (which fires with the 'generating'
  // placeholder) can't do the completion bookkeeping. Repeat the cache
  // invalidations here the moment polling observes the generating→completed
  // flip, so the sidebar check-mark and attempt count update without a reload.
  const latestStatus = latest.data?.status;
  const prevStatusRef = useRef<typeof latestStatus>(latestStatus);
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = latestStatus;
    if (!isBackground || latestStatus === prev) return;
    if (latestStatus === 'completed' || latestStatus === 'failed') {
      queryClient.invalidateQueries({ queryKey: countKey });
      queryClient.invalidateQueries({ queryKey: ['maestro-completed-activities', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['maestro-profile-context', user?.id] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBackground, latestStatus]);

  // Effective attempt cap:
  //   admins → unlimited
  //   paid users (any tier) → 3 attempts (2 retries) on every activity,
  //     unconditionally — paid plans always include the retry allowance,
  //     event retentativa logic doesn't apply.
  //   event students, bonus granted by admin AND already submitted at
  //     least once → 2 attempts (one retry). The bonus only applies to
  //     activities the student has actually touched — first-time
  //     attempts on a brand new activity always come from the default
  //     cap of 1, and the bonus unlocks the retry retroactively after
  //     the first submission.
  //   event students, no bonus → 1 attempt (no retries)
  // "Paid" segue o cohort do workspace (paid_subscriptions, a mesma definição
  // do useMaestroOwnership) — antes usava a assinatura viva (subscriptions
  // active/past_due), e um pago com a linha de billing fora desses status
  // perdia o Refazer mesmo com o resto do Maestro o tratando como pago.
  // O cap daqui controla a UI (botão Refazer); a barreira real é o trigger
  // maestro.enforce_attempt_limit no banco (BRL-318), que espelha esta regra.
  const { isMaestroAdmin } = useMaestroRole();
  const { hasRetryBonus } = useMyRetryBonus();
  const { data: ownership } = useMaestroOwnership();
  const isPaid = ownership?.cohort === 'paid';
  const attemptCount = attempts.data ?? 0;
  const effectiveMaxAttempts = isMaestroAdmin
    ? Number.POSITIVE_INFINITY
    : isPaid
      ? 3
      : hasRetryBonus && attemptCount > 0 ? 2 : 1;
  const retriesUsed = Math.max(0, attemptCount - 1);
  const retriesLeft = Number.isFinite(effectiveMaxAttempts)
    ? Math.max(0, (effectiveMaxAttempts as number) - 1 - retriesUsed)
    : Number.POSITIVE_INFINITY;
  const canRetry = attemptCount > 0 && attemptCount < effectiveMaxAttempts;

  return {
    latest: latest.data ?? null,
    isLoading: latest.isLoading || attempts.isLoading,
    submit: submit.mutate,
    submitAsync: submit.mutateAsync,
    isSubmitting: submit.isPending,
    error: submit.error as ActivitySubmissionError | null,
    /** Background mode: a server-side generation is still in flight. */
    isGenerating: latest.data?.status === 'generating',
    /** Background mode: the latest generation failed with this message. */
    generationError:
      latest.data?.status === 'failed'
        ? (latest.data.error_message ?? 'Não foi possível gerar. Tente novamente.')
        : null,
    attemptCount,
    retriesUsed,
    retriesLeft,
    canRetry,
  };
}
