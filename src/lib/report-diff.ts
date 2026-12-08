/**
 * Computes a structured diff between an original AI-generated report and
 * a consultant-edited version. Used to track what consultants change so
 * we can improve system prompts over time.
 */

export interface DiffEntry {
  path: string;
  original: any;
  edited: any;
  type: 'modified' | 'added' | 'removed';
}

const SKIP_KEYS = new Set([
  'version', 'generated_at', 'model', 'approved_at', 'approved_by',
]);

export function computeReportDiff(original: any, edited: any): DiffEntry[] {
  const diffs: DiffEntry[] = [];
  deepDiff(original, edited, '', diffs);
  return diffs;
}

function deepDiff(a: any, b: any, path: string, diffs: DiffEntry[]): void {
  if (a === b) return;

  // Both null/undefined — no diff
  if (a == null && b == null) return;

  // One side is null/undefined
  if (a == null && b != null) {
    diffs.push({ path: path || '(root)', original: a, edited: b, type: 'added' });
    return;
  }
  if (a != null && b == null) {
    diffs.push({ path: path || '(root)', original: a, edited: b, type: 'removed' });
    return;
  }

  // Different types
  if (typeof a !== typeof b) {
    diffs.push({ path: path || '(root)', original: a, edited: b, type: 'modified' });
    return;
  }

  // Arrays
  if (Array.isArray(a) && Array.isArray(b)) {
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      const itemPath = `${path}[${i}]`;
      if (i >= a.length) {
        diffs.push({ path: itemPath, original: undefined, edited: b[i], type: 'added' });
      } else if (i >= b.length) {
        diffs.push({ path: itemPath, original: a[i], edited: undefined, type: 'removed' });
      } else {
        deepDiff(a[i], b[i], itemPath, diffs);
      }
    }
    return;
  }

  // Objects
  if (typeof a === 'object' && typeof b === 'object') {
    const allKeys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of allKeys) {
      if (SKIP_KEYS.has(key)) continue;
      const childPath = path ? `${path}.${key}` : key;
      deepDiff(a[key], b[key], childPath, diffs);
    }
    return;
  }

  // Primitives (string, number, boolean)
  if (a !== b) {
    diffs.push({ path: path || '(root)', original: a, edited: b, type: 'modified' });
  }
}
