import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useActivityScope, type ActivityScope } from './useActivityDefinitions';
import { useMaestroOwnership } from './useMaestroOwnership';
import { useMaestroActiveScope } from '@/contexts/MaestroActiveScopeContext';
import { useResolvedActiveTarget } from './useResolvedActiveTarget';
import type { SubmissionTarget } from './useActivitySubmission';

// Manages "which business/product is this submission for?" state for a single
// activity component. Reads the activity's scope, the user's owned businesses
// and products, and produces:
//   - `targets` — the list of pickable options (empty for user-scoped)
//   - `selectedId` / `setSelectedId` — controlled state, defaults to primary
//   - `target` — pass directly into useActivitySubmission's `target` option
//
// Event users still resolve a `target` of `{}` because their submissions are
// untagged (NULL business_id / product_id) — same as user-scoped activities.
//
// Paid users with a single business/product also resolve a single auto-picked
// target with no UI required; only multi-business / multi-product paid users
// see a real picker.

export interface ScopedTargetOption {
  id: string;
  label: string;
  isPrimary: boolean;
  // Each product option also carries the parent business name so the picker
  // can show "Product (Business)" when the user has products across multiple
  // businesses on the Business tier.
  businessName?: string;
}

export interface ScopedSubmissionTarget {
  scope: ActivityScope;
  cohort: 'event' | 'paid';
  /** User-scoped or event cohort: empty array, no picker rendered. */
  targets: ScopedTargetOption[];
  /** Currently picked option id (one of `targets[].id`), or null while loading. */
  selectedId: string | null;
  setSelectedId: (id: string) => void;
  /** Ready to pass into useActivitySubmission. */
  target: SubmissionTarget;
  /** True once ownership and scope have resolved (avoid submitting while null). */
  isReady: boolean;
  /** True when there's more than one target — picker UI should be shown. */
  needsPicker: boolean;
}

export function useScopedSubmissionTarget(activityKey: string): ScopedSubmissionTarget {
  const scope = useActivityScope(activityKey);
  const { data: ownership, isLoading: ownershipLoading } = useMaestroOwnership();
  // TI-413: negócio ativo da sessão, para o fallback de assinante sem nenhum
  // produto cadastrado (empresa vinda do Salus, sem linha em maestro.products).
  const activeTarget = useResolvedActiveTarget();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Resolve the active target from, in priority order:
  //   1. URL search params — PersonaPanel deep-links carry `?product=` /
  //      `?business=` so a click from the produto tab lands on the right one.
  //   2. MaestroActiveScopeContext — the top-bar selectors in MaestroLayout
  //      let the user pick once and have every bloco / activity / generator
  //      inherit that selection.
  //   3. Primary auto-pick (handled below in the effect).
  const [searchParams] = useSearchParams();
  const ctx = useMaestroActiveScope();
  const urlBusinessId = searchParams.get('business') ?? ctx.businessId;
  const urlProductId = searchParams.get('product') ?? ctx.productId;

  const targets = useMemo<ScopedTargetOption[]>(() => {
    if (!ownership) return [];
    if (scope === 'business') {
      return ownership.businesses.map((b) => ({
        id: b.id,
        label: b.name,
        isPrimary: b.is_primary,
      }));
    }
    if (scope === 'product') {
      return ownership.businesses.flatMap((b) =>
        b.products.map((p) => ({
          id: p.id,
          label: p.name,
          isPrimary: p.is_primary,
          businessName: b.name,
        })),
      );
    }
    return [];
  }, [ownership, scope]);

  // Default to the primary target on first resolve. If the previously selected
  // id is no longer in the list (e.g., user removed a product), fall back to
  // primary. When the URL carries a matching ?product= / ?business= param,
  // prefer it — that's PersonaPanel handing off the active scope.
  useEffect(() => {
    if (targets.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (selectedId && targets.some((t) => t.id === selectedId)) return;
    const urlId = scope === 'product' ? urlProductId : scope === 'business' ? urlBusinessId : null;
    const fromUrl = urlId ? targets.find((t) => t.id === urlId) : null;
    const primary = fromUrl ?? targets.find((t) => t.isPrimary) ?? targets[0];
    setSelectedId(primary.id);
  }, [targets, selectedId, scope, urlBusinessId, urlProductId]);

  const cohort = ownership?.cohort ?? 'event';

  const target = useMemo<SubmissionTarget>(() => {
    // Event users always submit untagged.
    if (cohort === 'event') return {};
    if (scope === 'business' && selectedId) return { businessId: selectedId };
    if (scope === 'product' && selectedId) return { productId: selectedId };
    // TI-413: assinante sem NENHUM produto (targets vazio) submetendo uma
    // atividade product-scoped — tagueia com o negócio ativo para a submissão
    // ser atribuível. O gate (useCompletedActivities) aceita essas submissões
    // enquanto o negócio não tiver produto cadastrado.
    if (scope === 'product' && targets.length === 0 && activeTarget.businessId)
      return { businessId: activeTarget.businessId };
    return {};
  }, [cohort, scope, selectedId, targets.length, activeTarget.businessId]);

  return {
    scope,
    cohort,
    targets,
    selectedId,
    setSelectedId,
    target,
    isReady:
      !ownershipLoading &&
      (scope === 'user' ||
        cohort === 'event' ||
        selectedId !== null ||
        // TI-413: sem produtos não há o que selecionar — submissão/skip
        // seguem com a tag do negócio ativo em vez de esperar para sempre.
        (scope === 'product' && targets.length === 0)),
    needsPicker: cohort === 'paid' && scope !== 'user' && targets.length > 1,
  };
}
