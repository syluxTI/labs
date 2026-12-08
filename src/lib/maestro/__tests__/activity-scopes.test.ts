import { describe, it, expect } from 'vitest';
import { ACTIVITY_SCOPES, SCOPE_BY_ACTIVITY_KEY } from '../activity-scopes';
import { activityRegistry } from '@/components/maestro/activities/registry';

const VALID_SCOPES = new Set(['user', 'business', 'product']);

describe('activity-scopes — integrity', () => {
  it('every activity_key is unique', () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const def of ACTIVITY_SCOPES) {
      if (seen.has(def.activity_key)) dupes.push(def.activity_key);
      seen.add(def.activity_key);
    }
    expect(dupes).toEqual([]);
  });

  it('every scope is one of user | business | product', () => {
    const invalid = ACTIVITY_SCOPES.filter((d) => !VALID_SCOPES.has(d.scope));
    expect(invalid).toEqual([]);
  });

  it('every activity_key resolves to a registered activity component', () => {
    // turing-event-chat is registered too, so we don't allow gaps in either direction.
    const orphans = ACTIVITY_SCOPES.filter((d) => !activityRegistry[d.activity_key]);
    expect(orphans).toEqual([]);
  });

  it('SCOPE_BY_ACTIVITY_KEY mirrors ACTIVITY_SCOPES exactly', () => {
    expect(SCOPE_BY_ACTIVITY_KEY.size).toBe(ACTIVITY_SCOPES.length);
    for (const def of ACTIVITY_SCOPES) {
      expect(SCOPE_BY_ACTIVITY_KEY.get(def.activity_key)).toBe(def.scope);
    }
  });
});
