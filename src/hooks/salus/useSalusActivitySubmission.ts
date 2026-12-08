import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useSalusRole } from './useSalusRole';

// Slim Salus equivalent of Maestro's useActivitySubmission. Salus has no
// product/business scoping (event-only product), so the hook is simpler:
// - latest submission row for (user, activity_key) — scoped only by user
// - attempt count for retry caps
// - submitAsync invokes the named edge function and returns the inserted row
//
// All reads/writes go through salus.activity_submissions. Edge functions
// must return `{ submission: <row> }` to match this hook's contract.

export interface SalusActivitySubmissionRow<TInput = unknown, TOutput = unknown> {
  id: string;
  user_id: string;
  activity_key: string;
  day: number;
  bloco_id: number;
  input: TInput;
  output: TOutput;
  model: string | null;
  created_at: string;
}

interface UseSalusActivitySubmissionOptions {
  /** Edge function name (e.g. 'salus-activity-prompt-initial') that
   *  performs the LLM call and inserts the row. Must return `{ submission }`. */
  functionName: string;
}

const STUDENT_RETRY_LIMIT = 3;

export function useSalusActivitySubmission<
  TInput extends Record<string, unknown> = Record<string, unknown>,
  TOutput = unknown,
>(activityKey: string, options: UseSalusActivitySubmissionOptions) {
  const { user } = useAuthContext();
  const { isSalusAdmin } = useSalusRole();
  const queryClient = useQueryClient();

  const queryKey = ['salus-activity-submission', activityKey, user?.id];
  const countKey = ['salus-activity-submission-count', activityKey, user?.id];

  const latest = useQuery({
    queryKey,
    enabled: !!user,
    queryFn: async (): Promise<SalusActivitySubmissionRow<TInput, TOutput> | null> => {
      const { data, error } = await supabase
        .schema('salus')
        .from('activity_submissions')
        .select('*')
        .eq('activity_key', activityKey)
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as SalusActivitySubmissionRow<TInput, TOutput>) ?? null;
    },
  });

  const attempts = useQuery({
    queryKey: countKey,
    enabled: !!user,
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .schema('salus')
        .from('activity_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('activity_key', activityKey)
        .eq('user_id', user!.id);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const submit = useMutation({
    mutationFn: async (input: TInput): Promise<SalusActivitySubmissionRow<TInput, TOutput>> => {
      const invokeOnce = () =>
        supabase.functions.invoke(options.functionName, {
          body: input as Record<string, unknown>,
        });

      let { data, error } = await invokeOnce();

      // 401 from these functions means our cached access token no longer maps
      // to a live GoTrue session (e.g. the user signed in again in another
      // tab and the old session row was deleted). Try one refresh + retry;
      // if the refresh fails, drop the user at the salus login screen instead
      // of surfacing a dead-end "Unauthorized" toast.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const status = (error as any)?.context?.status as number | undefined;
      if (error && status === 401) {
        const { data: refreshed, error: refreshError } =
          await supabase.auth.refreshSession();
        if (refreshError || !refreshed?.session) {
          await supabase.auth.signOut();
          window.location.href = '/pulso/login';
          throw new Error('Sua sessão expirou. Entre novamente.');
        }
        ({ data, error } = await invokeOnce());
      }

      if (error) {
        // Unwrap server JSON body for a more useful message
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ctx = (error as any)?.context;
        let bodyMessage: string | undefined;
        try {
          if (ctx?.json) {
            const body = (await ctx.json()) as { error?: unknown; message?: unknown } | null;
            if (body && typeof body.error === 'string') bodyMessage = body.error;
            else if (body && typeof body.message === 'string') bodyMessage = body.message;
          }
        } catch { /* ignore */ }
        throw new Error(bodyMessage ?? error.message ?? 'Falha ao enviar atividade.');
      }
      if (!data?.submission) {
        throw new Error('Edge function returned no submission');
      }
      return data.submission as SalusActivitySubmissionRow<TInput, TOutput>;
    },
    onSuccess: (row) => {
      queryClient.setQueryData(queryKey, row);
      queryClient.invalidateQueries({ queryKey: countKey });
    },
  });

  const attemptCount = attempts.data ?? 0;
  const retriesLeft = isSalusAdmin
    ? Infinity
    : Math.max(0, STUDENT_RETRY_LIMIT - attemptCount);

  return {
    latest: latest.data ?? null,
    isLoading: latest.isLoading,
    isSubmitting: submit.isPending,
    submitAsync: submit.mutateAsync,
    error: submit.error as Error | null,
    retriesLeft,
  };
}
