import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PLAYBOOK_SOURCE_KEYS,
  PLAYBOOK_SOURCE_LABELS,
  PLAYBOOK_SOURCE_COUNT,
  PLAYBOOK_MANUAL_BY_KEY,
} from '../playbook-sources';
import { activityRegistry } from '@/components/maestro/activities/registry';

describe('playbook-sources — integrity', () => {
  it('PLAYBOOK_SOURCE_KEYS has no duplicates', () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const k of PLAYBOOK_SOURCE_KEYS) {
      if (seen.has(k)) dupes.push(k);
      seen.add(k);
    }
    expect(dupes).toEqual([]);
  });

  it('PLAYBOOK_SOURCE_COUNT matches the array length', () => {
    expect(PLAYBOOK_SOURCE_COUNT).toBe(PLAYBOOK_SOURCE_KEYS.length);
  });

  it('every source key has a matching label', () => {
    const missing = PLAYBOOK_SOURCE_KEYS.filter((k) => !PLAYBOOK_SOURCE_LABELS[k]);
    expect(missing).toEqual([]);
  });

  it('every source key resolves to a registered activity component', () => {
    const orphans = PLAYBOOK_SOURCE_KEYS.filter((k) => !activityRegistry[k]);
    expect(orphans).toEqual([]);
  });

  it('every source key is assigned to a valid manual (1-3)', () => {
    for (const k of PLAYBOOK_SOURCE_KEYS) {
      const manual = PLAYBOOK_MANUAL_BY_KEY[k];
      expect(manual).toBeGreaterThanOrEqual(1);
      expect(manual).toBeLessThanOrEqual(3);
    }
  });
});

/* ─── Frontend ↔ Deno sync ────────────────────────────────────────── */
/* The Deno edge function in supabase/functions/maestro-playbook/index.ts
   hardcodes its own SOURCE_KEYS list because Deno can't import from
   src/. The two lists MUST stay in sync — a key added on the frontend
   but missing on the Deno side silently drops that activity from the
   capstone playbook AI prompt context, and vice versa.

   We can't import the Deno module from a Node test, so we read its
   source as text and regex out the SOURCE_KEYS array body, then compare
   the resulting set to the frontend's. */

describe('playbook-sources — frontend ↔ Deno duplicate sync', () => {
  function extractDenoSourceKeys(): string[] {
    const path = resolve(__dirname, '../../../../supabase/functions/maestro-playbook/index.ts');
    const source = readFileSync(path, 'utf8');
    const match = source.match(/const\s+SOURCE_KEYS\s*=\s*\[([\s\S]*?)\]/);
    expect(match, 'Deno SOURCE_KEYS array not found — has the constant been renamed?').toBeTruthy();
    return Array.from(match![1].matchAll(/"([^"]+)"/g)).map((m) => m[1]);
  }

  it('Deno SOURCE_KEYS matches frontend PLAYBOOK_SOURCE_KEYS as a set', () => {
    const denoKeys = new Set(extractDenoSourceKeys());
    const frontendKeys = new Set<string>(PLAYBOOK_SOURCE_KEYS);

    const onlyInDeno = [...denoKeys].filter((k) => !frontendKeys.has(k));
    const onlyInFrontend = [...frontendKeys].filter((k) => !denoKeys.has(k));

    expect({ onlyInDeno, onlyInFrontend }).toEqual({
      onlyInDeno: [],
      onlyInFrontend: [],
    });
  });

  it('Deno SOURCE_KEYS has the same length as the frontend list (catches duplicates added on either side)', () => {
    const denoKeys = extractDenoSourceKeys();
    expect(denoKeys.length).toBe(PLAYBOOK_SOURCE_KEYS.length);
  });
});
