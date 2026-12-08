import { atlasProgram } from './program';

// Day 0 (Essenciais de IA) lives outside the linear unlock-position array
// (positions 1-19 are reserved for Days 1-3). Its blocos default to
// unlocked; admins can explicitly block one via atlas.toggle_essenciais,
// which adds the bloco id to atlas.program_state.blocked_essenciais.

/** Convert (day, moduleId) to linear position (1-based). Returns 0 for
 *  day=0 (Day 0 uses blocked_essenciais, not the linear array) or if the
 *  day isn't in the program. */
export function toLinearPosition(day: number, moduleId: number): number {
  if (day === 0) return 0;
  let offset = 0;
  for (const d of atlasProgram) {
    if (d.day === 0) continue; // Essenciais doesn't occupy linear positions
    if (d.day === day) return offset + moduleId;
    offset += d.modules.length;
  }
  return 0;
}

/** Total number of unlockable modules across all days. Excludes Day 0. */
export function getTotalModules(): number {
  return atlasProgram
    .filter((d) => d.day !== 0)
    .reduce((sum, d) => sum + d.modules.length, 0);
}

/** Check if a specific module is unlocked given the set of unlocked positions.
 *  Day 0 defaults to unlocked; admins can block individual blocos by adding
 *  their id to blockedEssenciais. */
export function isModuleUnlocked(
  day: number,
  moduleId: number,
  unlockedModules: Set<number>,
  blockedEssenciais?: Set<number>,
): boolean {
  if (day === 0) return !blockedEssenciais?.has(moduleId);
  const pos = toLinearPosition(day, moduleId);
  return pos > 0 && unlockedModules.has(pos);
}
