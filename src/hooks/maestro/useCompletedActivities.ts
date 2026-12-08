import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useAuthContext } from '@/contexts/AuthContext';
import { useMaestroOwnership } from './useMaestroOwnership';
import { useMaestroWorkspaceMembers } from './useMaestroWorkspace';
import { useResolvedActiveTarget } from './useResolvedActiveTarget';
import { useActivityDefinitions, type ActivityScope } from './useActivityDefinitions';

// Scope-aware activity completion. An activity is "complete" when:
//   - scope=user     → at least one submission exists (any cohort, ignores business/product)
//   - scope=business → a submission exists for the ACTIVE business (session scope, BRL-297)
//   - scope=product  → a submission exists for the ACTIVE product
// Event users only have 1 business + 1 product (synthesized from the shared
// company), so any submission marks the activity complete for them regardless
// of scope.
//
// Completion is measured against the ACTIVE session target, never against the
// union of every discovered company: since BRL-295 the ownership discovery
// also surfaces the user's account company (company_products carries one
// 'maestro' link per active product of the user — including on companies that
// are not Maestro businesses). Requiring a submission per discovered company
// locked business-scoped activities at 1/2 forever for every paid user whose
// Maestro business lives in a company other than profiles.company_id.
// doneTargetIds still carries EVERY owned target with a submission, so
// per-target consumers (PersonaPanel tabs, BusinessMindMap) keep working.

export interface ActivityCompletion {
  scope: ActivityScope;
  total: number;
  done: number;
  doneTargetIds: Set<string>;
  /** Tem submissão REAL (o cliente fez a atividade). */
  isComplete: boolean;
  /**
   * BRL-340: o cliente declarou "não possuo esses dados" para o alvo ativo.
   * Mutuamente exclusivo com isComplete — a UI trata os dois casos diferente.
   */
  isSkipped: boolean;
  /**
   * Concluída OU pulada. É isto que os gates do Playbook/Planejamento usam:
   * pular resolve a pendência sem fingir que virou conteúdo.
   */
  isResolved: boolean;
}

const DEFAULT_COMPLETION: ActivityCompletion = {
  scope: 'user',
  total: 1,
  done: 0,
  doneTargetIds: new Set(),
  isComplete: false,
  isSkipped: false,
  isResolved: false,
};

type SubmissionRow = {
  activity_key: string;
  // BRL-295: submissões business-scoped carregam a EMPRESA (shared.companies).
  company_id: string | null;
  product_id: string | null;
  // BRL-340: 'completed' = resposta real; 'skipped' = "não possuo esses dados".
  status: string;
};

export function useCompletedActivities() {
  const { user } = useAuthContext();
  const ownership = useMaestroOwnership();
  const definitionsQ = useActivityDefinitions();
  // Alvo ativo da sessão ("Trabalhando em"), resolvido pela regra única
  // compartilhada com PlaybookPanel/PlanejamentoPanel (BRL-318).
  const activeTarget = useResolvedActiveTarget();
  // Workspace compartilhado (BRL-223 Fase 2b): submissões de qualquer sócio
  // contam como concluídas. Não bloqueia na resolução dos memberIds — o
  // fallback [user.id] responde primeiro e o queryKey refaz quando chegam.
  const { memberIds } = useMaestroWorkspaceMembers();

  const submissionsQ = useQuery({
    queryKey: ['maestro-completed-activities', user?.id, memberIds],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<SubmissionRow[]> => {
      const { data, error } = await maestroClient
        .from('activity_submissions')
        .select('activity_key, company_id, product_id, status')
        .in('user_id', memberIds)
        // Playbook/Planejamento rows exist with status='generating'/'failed'
        // while the background generation runs — those aren't done yet.
        // BRL-340: 'skipped' entra porque resolve o gate dos capstones, mas é
        // separado de 'completed' no cálculo abaixo — nunca vira conteúdo.
        .in('status', ['completed', 'skipped']);
      if (error) throw error;
      return (data as unknown as SubmissionRow[]) ?? [];
    },
  });

  const map = useMemo(() => {
    const submissions = submissionsQ.data ?? [];
    const definitions = definitionsQ.data ?? [];
    const cohort = ownership.data?.cohort ?? 'event';
    const businesses = ownership.data?.businesses ?? [];
    const businessIds = businesses.map((b) => b.id);
    const productIds = businesses.flatMap((b) => b.products.map((p) => p.id));

    const scopeByKey = new Map<string, ActivityScope>(
      definitions.map((d) => [d.activity_key, d.scope]),
    );

    // TI-413: número de produtos do NEGÓCIO ativo. Assinante cuja empresa
    // nasceu fora do enroll (Salus) pode não ter nenhuma linha em
    // maestro.products — nesse caso as submissões product-scoped nascem sem
    // tag (não havia produto para escolher) e o casamento por produto ativo
    // abaixo nunca fecha: ~25 atividades ficavam pendentes para sempre e o
    // progresso travava em ~12/38 para quem fez quase tudo.
    const activeBusinessProductCount =
      businesses.find((b) => b.id === activeTarget.businessId)?.products.length ?? 0;

    const submissionsByKey = new Map<string, SubmissionRow[]>();
    for (const s of submissions) {
      const arr = submissionsByKey.get(s.activity_key) ?? [];
      arr.push(s);
      submissionsByKey.set(s.activity_key, arr);
    }

    const result = new Map<string, ActivityCompletion>();
    const allKeys = new Set<string>([
      ...scopeByKey.keys(),
      ...submissionsByKey.keys(),
    ]);

    for (const key of allKeys) {
      const scope = scopeByKey.get(key) ?? 'user';
      const all = submissionsByKey.get(key) ?? [];
      // BRL-340: respostas reais e skips são contados separadamente. Uma
      // resposta real sempre ganha do skip — se o cliente pulou e depois
      // respondeu (ou um sócio respondeu), a atividade está concluída, não
      // pulada.
      const subs = all.filter((s) => s.status === 'completed');
      const skips = all.filter((s) => s.status === 'skipped');

      // Event users always do each activity once: any submission = complete.
      if (cohort === 'event' || scope === 'user') {
        const isComplete = subs.length > 0;
        const isSkipped = !isComplete && skips.length > 0;
        result.set(key, {
          scope,
          total: 1,
          done: isComplete ? 1 : 0,
          doneTargetIds: isComplete ? new Set(['_self_']) : new Set(),
          isComplete,
          isSkipped,
          isResolved: isComplete || isSkipped,
        });
        continue;
      }

      const targetIds = scope === 'business' ? businessIds : productIds;
      const targetIdOf = (s: SubmissionRow) =>
        scope === 'business' ? s.company_id : s.product_id;
      const ownedTargetIds = (rows: SubmissionRow[]) =>
        new Set(
          rows
            .map(targetIdOf)
            .filter((id): id is string => !!id && targetIds.includes(id)),
        );

      const doneTargetIds = ownedTargetIds(subs);
      const skippedTargetIds = ownedTargetIds(skips);
      const activeTargetId =
        scope === 'business' ? activeTarget.businessId : activeTarget.productId;
      // TI-413: negócio ativo sem nenhum produto — valem as submissões sem
      // product_id que sejam do negócio ativo (tagueadas pelo
      // useScopedSubmissionTarget pós-fix) ou sem tag nenhuma (anteriores).
      // Submissão tagueada com um produto de verdade segue fora: pertence a
      // outro alvo.
      const productlessFallback =
        scope === 'product' &&
        !!activeTarget.businessId &&
        activeBusinessProductCount === 0;
      const matchesProductlessBusiness = (rows: SubmissionRow[]) =>
        rows.some(
          (s) =>
            !s.product_id &&
            (!s.company_id || s.company_id === activeTarget.businessId),
        );
      const isComplete = productlessFallback
        ? matchesProductlessBusiness(subs)
        : !!activeTargetId && doneTargetIds.has(activeTargetId);
      const isSkipped =
        !isComplete &&
        (productlessFallback
          ? matchesProductlessBusiness(skips)
          : !!activeTargetId && skippedTargetIds.has(activeTargetId));
      result.set(key, {
        scope,
        total: 1,
        done: isComplete ? 1 : 0,
        doneTargetIds,
        isComplete,
        isSkipped,
        isResolved: isComplete || isSkipped,
      });
    }

    return result;
  }, [
    submissionsQ.data,
    definitionsQ.data,
    ownership.data,
    activeTarget.businessId,
    activeTarget.productId,
  ]);

  const completed = useMemo(() => {
    const set = new Set<string>();
    for (const [key, c] of map) if (c.isComplete) set.add(key);
    return set;
  }, [map]);

  // BRL-340: concluídas + puladas. É o conjunto que destrava Playbook e
  // Planejamento — `completed` segue significando "o cliente fez", para as
  // superfícies que mostram progresso real (sidebar, mind map, persona).
  const resolved = useMemo(() => {
    const set = new Set<string>();
    for (const [key, c] of map) if (c.isResolved) set.add(key);
    return set;
  }, [map]);

  const skipped = useMemo(() => {
    const set = new Set<string>();
    for (const [key, c] of map) if (c.isSkipped) set.add(key);
    return set;
  }, [map]);

  return {
    completed,
    resolved,
    skipped,
    isLoading: submissionsQ.isLoading || definitionsQ.isLoading || ownership.isLoading,
    isCompleted: (activityKey: string): boolean =>
      map.get(activityKey)?.isComplete ?? false,
    isSkipped: (activityKey: string): boolean =>
      map.get(activityKey)?.isSkipped ?? false,
    isResolved: (activityKey: string): boolean =>
      map.get(activityKey)?.isResolved ?? false,
    getCompletion: (activityKey: string): ActivityCompletion =>
      map.get(activityKey) ?? DEFAULT_COMPLETION,
  };
}
