// Atlas Planejamento — single registry of every aplique-agora activity that
// feeds the consolidated 30-day plan capstone. Spans all 3 days of the Focus
// formation: D1 (21 atlas keys) + D2 (20 maestro-embed keys) + D3 (32 atlas
// keys) = 73 keys.
//
// The activity_key for the capstone sentinel row is `atlas-planejamento`,
// stored in `atlas.activity_submissions` with day=0 / bloco_id=0 — same
// convention Maestro uses for its own Planejamento capstone.
//
// The list is duplicated in `supabase/functions/atlas-planejamento/index.ts`
// because Deno can't import from src/. Keep both in sync; a unit test in
// `src/lib/atlas/__tests__/dia-output-sources.test.ts` asserts the count.

import {
  ATLAS_DIA_APLIQUE_KEYS,
  getDayApliqueKeys,
} from '@/lib/atlas/dia-output-sources';
import { DAY2_ACTIVITY_TITLES } from '@/lib/atlas/day2-activity-titles';

export const ATLAS_PLANEJAMENTO_ACTIVITY_KEY = 'atlas-planejamento';

/** Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day
 *  registries so the source list never drifts. */
export const ATLAS_PLANEJAMENTO_SOURCE_KEYS: string[] = [
  ...(ATLAS_DIA_APLIQUE_KEYS[1] ?? []),
  ...(ATLAS_DIA_APLIQUE_KEYS[2] ?? []),
  ...(ATLAS_DIA_APLIQUE_KEYS[3] ?? []),
];

export const ATLAS_PLANEJAMENTO_SOURCE_COUNT = ATLAS_PLANEJAMENTO_SOURCE_KEYS.length;

/** Editorial day each source key belongs to (1 | 2 | 3). Used by the panel's
 *  locked-state list to deep-link to the right day tab. */
export const ATLAS_PLANEJAMENTO_SOURCE_DAY: Record<string, 1 | 2 | 3> = (() => {
  const map: Record<string, 1 | 2 | 3> = {};
  for (const day of [1, 2, 3] as const) {
    for (const k of getDayApliqueKeys(day)) map[k] = day;
  }
  return map;
})();

/** Human label per source key. D1/D3 titles live in atlas.activity_definitions
 *  (queried server-side); D2 titles come from the hardcoded Day-2 map. This
 *  client copy is the fallback used by the panel's locked-state listing — the
 *  edge function reads its own DB-backed labels for the prompt. */
export const ATLAS_PLANEJAMENTO_SOURCE_LABELS: Record<string, string> = (() => {
  const labels: Record<string, string> = { ...DAY2_ACTIVITY_TITLES };
  // For D1/D3 keys we don't have a frontend label table — fall back to the
  // raw key in the panel UI. The PDF/recap always uses the DB-resolved title.
  return labels;
})();
