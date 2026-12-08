import { salusProgram } from '@/data/salus/program';
import type { ProgramDay } from '@/data/salus/types';

// Salus (Focus 2026) doesn't have an event-vs-paid split — every Salus user
// sees the full program. Kept as a hook (instead of importing salusProgram
// directly) to mirror the Maestro pattern and leave room for future filters
// (e.g. cohort-specific module gating).
export function useSalusProgram(): ProgramDay[] {
  return salusProgram;
}
