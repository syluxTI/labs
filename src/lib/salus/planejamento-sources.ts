// Salus Planejamento — single registry of every aplique-agora activity that
// feeds the consolidated 30-day plan capstone. Spans all 3 days of the Focus
// formation: D1 (21 salus keys) + D2 (20 maestro-embed keys) + D3 (32 salus
// keys) = 73 keys.
//
// The activity_key for the capstone sentinel row is `salus-planejamento`,
// stored in `salus.activity_submissions` with day=0 / bloco_id=0 — same
// convention Maestro uses for its own Planejamento capstone.
//
// The list is duplicated in `supabase/functions/salus-planejamento/index.ts`
// because Deno can't import from src/. Keep both in sync; a unit test in
// `src/lib/salus/__tests__/dia-output-sources.test.ts` asserts the count.

import {
  SALUS_DIA_APLIQUE_KEYS,
  getDayApliqueKeys,
} from '@/lib/salus/dia-output-sources';
import { DAY2_ACTIVITY_TITLES } from '@/lib/salus/day2-activity-titles';

export const SALUS_PLANEJAMENTO_ACTIVITY_KEY = 'salus-planejamento';

/** Ordered union of D1 + D2 + D3 aplique keys, lifted from the per-day
 *  registries so the source list never drifts. */
export const SALUS_PLANEJAMENTO_SOURCE_KEYS: string[] = [
  ...(SALUS_DIA_APLIQUE_KEYS[1] ?? []),
  ...(SALUS_DIA_APLIQUE_KEYS[2] ?? []),
  ...(SALUS_DIA_APLIQUE_KEYS[3] ?? []),
];

export const SALUS_PLANEJAMENTO_SOURCE_COUNT = SALUS_PLANEJAMENTO_SOURCE_KEYS.length;

/** Editorial day each source key belongs to (1 | 2 | 3). Used by the panel's
 *  locked-state list to deep-link to the right day tab. */
export const SALUS_PLANEJAMENTO_SOURCE_DAY: Record<string, 1 | 2 | 3> = (() => {
  const map: Record<string, 1 | 2 | 3> = {};
  for (const day of [1, 2, 3] as const) {
    for (const k of getDayApliqueKeys(day)) map[k] = day;
  }
  return map;
})();

/** Human label per source key. D1/D3 titles live in salus.activity_definitions
 *  (queried server-side); D2 titles come from the hardcoded Day-2 map. This
 *  client copy is the fallback used by the panel's locked-state listing — the
 *  edge function reads its own DB-backed labels for the prompt. */
export const SALUS_PLANEJAMENTO_SOURCE_LABELS: Record<string, string> = (() => {
  const labels: Record<string, string> = { ...DAY2_ACTIVITY_TITLES };
  // For D1/D3 keys we don't have a frontend label table — fall back to the
  // raw key in the panel UI. The PDF/recap always uses the DB-resolved title.
  return labels;
})();
