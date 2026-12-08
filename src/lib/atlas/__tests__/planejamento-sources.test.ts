import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  ATLAS_PLANEJAMENTO_ACTIVITY_KEY,
  ATLAS_PLANEJAMENTO_SOURCE_COUNT,
  ATLAS_PLANEJAMENTO_SOURCE_KEYS,
  ATLAS_PLANEJAMENTO_SOURCE_DAY,
} from '../planejamento-sources';
import { DAY2_ACTIVITY_TITLES } from '../day2-activity-titles';

describe('atlas planejamento-sources', () => {
  it('aggregates 33 source keys across the 3 days', () => {
    // Paridade com o Pulso (hard-delete + renumeração): D1=11 + D2=13 + D3=9.
    // D3 = Saúde(b3, 4) + Cultura(b4, 3) + Pessoas(b5, 2). Finanças (b1) e
    // Precificação (b2) são conteúdo editorial sem atividades, então não
    // contribuem com chaves; Síntese(d3-b6) segue fora do /atlas.
    expect(ATLAS_PLANEJAMENTO_SOURCE_COUNT).toBe(33);
    expect(ATLAS_PLANEJAMENTO_SOURCE_KEYS).toHaveLength(33);
    expect(new Set(ATLAS_PLANEJAMENTO_SOURCE_KEYS).size).toBe(33);
  });

  it('uses the sentinel activity_key the edge function expects', () => {
    expect(ATLAS_PLANEJAMENTO_ACTIVITY_KEY).toBe('atlas-planejamento');
  });

  it('maps every key to a day 1/2/3', () => {
    for (const k of ATLAS_PLANEJAMENTO_SOURCE_KEYS) {
      expect([1, 2, 3]).toContain(ATLAS_PLANEJAMENTO_SOURCE_DAY[k]);
    }
  });

  it('keeps the Day-2 title map in sync with the edge function copy', () => {
    // Deno can't import from src/, so the Day-2 title map is duplicated in
    // supabase/functions/atlas-planejamento/index.ts (and atlas-dia-output).
    // This guards against drift.
    const edgePath = resolve(
      __dirname,
      '../../../../supabase/functions/atlas-planejamento/index.ts',
    );
    const edgeSource = readFileSync(edgePath, 'utf-8');
    for (const [key, title] of Object.entries(DAY2_ACTIVITY_TITLES)) {
      // Each entry should appear verbatim in the edge function file.
      const line = `"${key}": "${title}"`;
      expect(
        edgeSource.includes(line),
        `Edge function missing or mismatched entry for ${key} (expected: ${line})`,
      ).toBe(true);
    }
  });
});
