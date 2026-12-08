import type { MissingPrereq, MissingPrereqSource } from './useActivitySubmission';
import { useMaestroProfileContext, type MaestroProfileContext } from './useMaestroProfileContext';

/**
 * Spec for a single prereq, declared per activity. Mirrors what the edge
 * function returns in its 400 `missing_prereqs` response, but lives on the
 * frontend so the activity component can pre-flight (show the panel BEFORE
 * the user fills the form) without a roundtrip.
 *
 * `field` MUST match a key on MaestroProfileContext — that's how we know
 * whether the user already has the data.
 */
export interface PrereqSpec {
  field: keyof MaestroProfileContext;
  label: string;
  placeholder?: string;
  source?: MissingPrereqSource;
}

/**
 * Common upstream activity references — re-used across many prereqs so
 * activity components stay consistent (and we can update a path in one place
 * if the curriculum reorganizes).
 */
export const POSICIONAMENTO_SOURCE: MissingPrereqSource = {
  kind: 'activity',
  activity_key: 'bloco-4-posicionamento',
  label: 'Posicionamento',
  path: '/maestro/dia/2/bloco/4',
};

export const ICP_SOURCE: MissingPrereqSource = {
  kind: 'activity',
  activity_key: 'vendas-bloco-3-icp',
  label: 'ICP',
  path: '/maestro/dia/4/bloco/3',
};

export const PROFILE_SOURCE: MissingPrereqSource = { kind: 'profile' };

/**
 * Evaluates an activity's prereq specs against the user's current profile
 * context. Returns the subset that's still missing — ready to feed into
 * MissingPrereqsPanel.
 */
export function useActivityMissingPrereqs(
  specs: readonly PrereqSpec[],
): { missing: MissingPrereq[]; isLoading: boolean } {
  const { data: profile, isLoading } = useMaestroProfileContext();
  if (!profile) return { missing: [], isLoading };
  const missing = specs
    .filter((spec) => !profile[spec.field]?.trim())
    .map<MissingPrereq>((spec) => ({
      field: spec.field,
      label: spec.label,
      placeholder: spec.placeholder,
      source: spec.source,
    }));
  return { missing, isLoading };
}
