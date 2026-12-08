import { describe, it, expect } from 'vitest';
import {
  toLinearPosition,
  isModuleUnlocked,
  isToolUnlocked,
  getTotalModules,
} from '../unlock-utils';
import { maestroProgram } from '../program';

// BRL Turbo curriculum: 5 content-based manuals.
//   1. Essenciais de IA       — 3 blocos  (positions 1-3)
//   2. Branding               — 10 blocos (positions 4-13)
//   3. Marketing              — 7 blocos  (positions 14-20)
//   4. Vendas                 — 12 blocos (positions 21-32)
//   5. IA para Empresários    — 11 blocos (positions 33-43)
// Total: 43 unlockable modules.

describe('unlock-utils (5 manuals: 3+10+7+12+11 = 43 modules)', () => {
  it('maestroProgram reflects the expected 5-manual shape', () => {
    expect(maestroProgram).toHaveLength(5);
    expect(maestroProgram[0].modules).toHaveLength(3);
    expect(maestroProgram[1].modules).toHaveLength(10);
    expect(maestroProgram[2].modules).toHaveLength(7);
    expect(maestroProgram[3].modules).toHaveLength(12);
    expect(maestroProgram[4].modules).toHaveLength(11);
  });

  it('getTotalModules returns the sum across manuals', () => {
    expect(getTotalModules()).toBe(43);
  });

  describe('toLinearPosition', () => {
    it('maps Essenciais de IA to positions 1..3', () => {
      expect(toLinearPosition(1, 1)).toBe(1);
      expect(toLinearPosition(1, 3)).toBe(3);
    });
    it('maps Branding to positions 4..13', () => {
      expect(toLinearPosition(2, 1)).toBe(4);
      expect(toLinearPosition(2, 10)).toBe(13);
    });
    it('maps Marketing to positions 14..20', () => {
      expect(toLinearPosition(3, 1)).toBe(14);
      expect(toLinearPosition(3, 7)).toBe(20);
    });
    it('maps Vendas to positions 21..32', () => {
      expect(toLinearPosition(4, 1)).toBe(21);
      expect(toLinearPosition(4, 12)).toBe(32);
    });
    it('maps IA para Empresários to positions 33..43', () => {
      expect(toLinearPosition(5, 1)).toBe(33);
      expect(toLinearPosition(5, 11)).toBe(43);
    });
    it('returns 0 for unknown manual', () => {
      expect(toLinearPosition(99, 1)).toBe(0);
    });
  });

  describe('isModuleUnlocked', () => {
    it('returns false when set is empty', () => {
      expect(isModuleUnlocked(1, 1, new Set())).toBe(false);
      expect(isModuleUnlocked(5, 11, new Set())).toBe(false);
    });
    it('unlocks only the explicitly included position', () => {
      expect(isModuleUnlocked(1, 1, new Set([1]))).toBe(true);
      expect(isModuleUnlocked(1, 2, new Set([1]))).toBe(false);
    });
    it('unlocks Branding bloco 1 when position 4 is in the set', () => {
      expect(isModuleUnlocked(2, 1, new Set([1, 2, 3]))).toBe(false);
      expect(isModuleUnlocked(2, 1, new Set([4]))).toBe(true);
    });
    it('can unlock non-sequential modules independently', () => {
      const modules = new Set([1, 5, 14, 43]);
      expect(isModuleUnlocked(1, 1, modules)).toBe(true);  // position 1
      expect(isModuleUnlocked(1, 2, modules)).toBe(false); // position 2 not included
      expect(isModuleUnlocked(2, 2, modules)).toBe(true);  // position 5
      expect(isModuleUnlocked(3, 1, modules)).toBe(true);  // position 14
      expect(isModuleUnlocked(5, 11, modules)).toBe(true); // position 43
    });
    it('returns false for unknown module (position 0)', () => {
      expect(isModuleUnlocked(99, 1, new Set([0]))).toBe(false);
    });
  });

  describe('isToolUnlocked', () => {
    it('returns false when the set is empty', () => {
      expect(isToolUnlocked(1, new Set())).toBe(false);
    });
    it('returns true only for tool ids present in the set', () => {
      const tools = new Set([1, 3, 7]);
      expect(isToolUnlocked(1, tools)).toBe(true);
      expect(isToolUnlocked(2, tools)).toBe(false);
      expect(isToolUnlocked(3, tools)).toBe(true);
      expect(isToolUnlocked(7, tools)).toBe(true);
    });
  });
});
