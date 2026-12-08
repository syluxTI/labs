import { atlasProgram } from '@/data/atlas/program';
import type { ProgramDay } from '@/data/atlas/types';

// Atlas (Focus 2026) doesn't have an event-vs-paid split — every Atlas user
// sees the full program. Kept as a hook (instead of importing atlasProgram
// directly) to mirror the Maestro pattern and leave room for future filters
// (e.g. cohort-specific module gating).
export function useAtlasProgram(): ProgramDay[] {
  return atlasProgram;
}
