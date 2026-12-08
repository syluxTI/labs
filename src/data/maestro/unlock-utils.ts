import { maestroProgram } from './program';

/** Convert (day, moduleId) to linear position (1-based). Returns 0 if the day isn't in the program. */
export function toLinearPosition(day: number, moduleId: number): number {
  let offset = 0;
  for (const d of maestroProgram) {
    if (d.day === day) return offset + moduleId;
    offset += d.modules.length;
  }
  return 0;
}

/** Total number of unlockable modules across all days. */
export function getTotalModules(): number {
  return maestroProgram.reduce((sum, d) => sum + d.modules.length, 0);
}

/** Check if a specific module is unlocked given the set of unlocked positions. */
export function isModuleUnlocked(day: number, moduleId: number, unlockedModules: Set<number>): boolean {
  const pos = toLinearPosition(day, moduleId);
  return pos > 0 && unlockedModules.has(pos);
}

/** Check if a specific tool is unlocked given the set of unlocked tool ids. */
export function isToolUnlocked(toolId: number, unlockedTools: Set<number>): boolean {
  return unlockedTools.has(toolId);
}
