// Per-day aplique-key registry — derived from atlasProgram so it can never
// drift out of sync with the editorial source.
//
// Activities are tagged with `kind: 'aplique' | 'ia_tool' | 'revisor'`. The
// default (no `kind`) is "aplique" — that's what the per-day output document
// aggregates.
//
// Replaces the previous per-bloco registry at
// src/lib/atlas/bloco-output-sources.ts. We keep the per-bloco grouping
// available for the PDF renderer (it still recaps the day by bloco), but the
// aggregation key is the day.

import { atlasProgram } from '@/data/atlas/program';
import type { ContentBlock } from '@/data/atlas/types';

/** Sentinel activity_key for the consolidated per-day document row. day=N,
 *  bloco_id=0 (the day-level marker). */
export const ATLAS_DIA_OUTPUT_ACTIVITY_KEY = 'atlas-dia-output';

export interface DayBloco {
  blocoId: number;
  blocoTitle: string;
  /** Aplique activity_keys for this bloco, in editorial order. */
  apliqueKeys: string[];
}

export interface DayApliqueGroup {
  day: number;
  dayTitle: string;
  blocos: DayBloco[];
  /** Flat list of every aplique key for the day, in editorial order. */
  allApliqueKeys: string[];
}

function isApliqueActivity(block: ContentBlock): block is Extract<ContentBlock, { type: 'activity' }> {
  return block.type === 'activity' && !('kind' in block && block.kind);
}

/** Day → ordered list of aplique keys (used by the edge function to know
 *  which submissions a complete day requires).
 *
 *  Day-0 entries from atlasProgram (the Essenciais custom activities) are
 *  excluded — they're standalone IA exercises, not part of the per-day
 *  aplique flow.
 *
 *  Day 2 activities are Maestro embeds — they submit to maestro.activity_
 *  submissions but appear in the Atlas program. The completeness check in
 *  DayOutputPanel reads atlas.activity_submissions today, so Day 2 needs a
 *  cross-schema completeness check separately. For now Day 2 keys are
 *  collected the same way; the panel falls back to "not started" until
 *  cross-schema reading lands. */
export const ATLAS_DIA_APLIQUE_KEYS: Record<number, string[]> = (() => {
  const out: Record<number, string[]> = {};
  for (const day of atlasProgram) {
    if (day.day <= 0) continue;
    const keys: string[] = [];
    for (const bloco of day.blocos) {
      for (const b of bloco.blocks) {
        if (isApliqueActivity(b)) keys.push(b.activity_key);
      }
    }
    if (keys.length === 0) continue;
    out[day.day] = keys;
  }
  return out;
})();

/** Day → structured grouping by bloco (used by the PDF renderer to recap
 *  the day in bloco order). */
export const ATLAS_DIA_GROUPS: DayApliqueGroup[] = (() => {
  const groups: DayApliqueGroup[] = [];
  for (const day of atlasProgram) {
    const blocos: DayBloco[] = [];
    const allApliqueKeys: string[] = [];
    for (const bloco of day.blocos) {
      const apliqueKeys = bloco.blocks
        .filter(isApliqueActivity)
        .map((b) => b.activity_key);
      if (apliqueKeys.length === 0) continue;
      blocos.push({ blocoId: bloco.id, blocoTitle: bloco.title, apliqueKeys });
      allApliqueKeys.push(...apliqueKeys);
    }
    if (blocos.length === 0) continue;
    groups.push({
      day: day.day,
      dayTitle: day.title,
      blocos,
      allApliqueKeys,
    });
  }
  return groups;
})();

/** Returns the ordered aplique-key list for a given day. Empty if unknown. */
export function getDayApliqueKeys(day: number): string[] {
  return ATLAS_DIA_APLIQUE_KEYS[day] ?? [];
}

/** Returns the bloco grouping for a given day. Null if unknown. */
export function getDayGroup(day: number): DayApliqueGroup | null {
  return ATLAS_DIA_GROUPS.find((g) => g.day === day) ?? null;
}
