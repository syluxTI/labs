import { maestroProgram } from '@/data/maestro/program';

// Build-once catalog so any UI surface can resolve an activity_key to:
//   - its human label (via activityLabel from BlocoSideNav, imported by callers)
//   - the bloco that contains it
//   - a deep-link URL that scrolls to it on the bloco page
//
// Mirrors the inline ACTIVITY_LOCATIONS maps already used in
// PlanejamentoPanel/PlaybookPanel; extracted here so the mind map can deep-link
// without duplicating yet another copy.

export interface ActivityLocation {
  day: number;
  blocoId: number;
  blocoTitle: string;
}

const ACTIVITY_LOCATIONS: Record<string, ActivityLocation> = (() => {
  const map: Record<string, ActivityLocation> = {};
  for (const programDay of maestroProgram) {
    for (const bloco of programDay.blocos) {
      for (const block of bloco.blocks) {
        if (block.type === 'activity') {
          map[block.activity_key] = {
            day: programDay.day,
            blocoId: bloco.id,
            blocoTitle: bloco.title,
          };
        }
      }
    }
  }
  return map;
})();

export function locateActivity(activityKey: string): ActivityLocation | null {
  return ACTIVITY_LOCATIONS[activityKey] ?? null;
}

/**
 * Build the URL for an activity. When the caller knows the user's current
 * scope (e.g. PersonaPanel knows which empresa/produto tab is active), the
 * matching `?business=` or `?product=` search param is appended so the
 * activity page can pre-select the same target via
 * `useScopedSubmissionTarget` — otherwise the page falls back to the user's
 * primary product/business.
 */
export function activityHref(
  activityKey: string,
  target?: { businessId?: string | null; productId?: string | null } | null,
): string | null {
  const loc = ACTIVITY_LOCATIONS[activityKey];
  if (!loc) return null;
  let url = `/maestro/dia/${loc.day}/bloco/${loc.blocoId}`;
  if (target?.productId) {
    url += `?product=${target.productId}`;
  } else if (target?.businessId) {
    url += `?business=${target.businessId}`;
  }
  return `${url}#activity-${activityKey}`;
}

// All activity keys present in the program (i.e. that have a content location).
// Activities defined in the activity_definitions DB table but not embedded in
// the program (e.g. tool activities) are excluded — there'd be nowhere to
// navigate the user.
export function allActivityKeys(): string[] {
  return Object.keys(ACTIVITY_LOCATIONS);
}
