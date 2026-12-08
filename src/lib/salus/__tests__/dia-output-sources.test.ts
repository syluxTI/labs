import { describe, it, expect } from 'vitest';
import {
  SALUS_DIA_APLIQUE_KEYS,
  SALUS_DIA_GROUPS,
  getDayApliqueKeys,
  getDayGroup,
} from '../dia-output-sources';

describe('salus dia-output-sources', () => {
  it('derives the expected aplique counts per day', () => {
    // Day 1: 11 aplique-agora exercises across 4 blocos (BRL-352 removed 5
    //         Porquês, 5 Forças de Porter, o exercício OKR, Plano de Sucessão,
    //         e os blocos 4 [JTBD/Blueprint] e 6 [Síntese/Pacto/Carta]).
    // Day 2: 13 maestro-embed activities across 4 blocos (BRL-352 removed Cinco
    //         Formas, Golden Circle, Persona, Touchpoints, CAC/LTV, SLA e Churn).
    // Day 3: 9 aplique-agora exercises across 3 blocos — Saúde(4) + Cultura(3) +
    //         Pessoas(2). Finanças (b1) e Precificação (b2) voltaram ao /pulso
    //         como conteúdo editorial SEM atividades (o hard-delete das
    //         definitions do BRL-352 não foi revertido), então não somam aqui e
    //         não aparecem em SALUS_DIA_GROUPS. Síntese (b6) segue fora.
    // Total: 33. If this changes, program.ts was edited — bump the constants.
    expect(getDayApliqueKeys(1)).toHaveLength(11);
    expect(getDayApliqueKeys(2)).toHaveLength(13);
    expect(getDayApliqueKeys(3)).toHaveLength(9);
  });

  it('exposes a single day-keyed registry', () => {
    expect(Object.keys(SALUS_DIA_APLIQUE_KEYS).map(Number).sort()).toEqual([1, 2, 3]);
    expect(SALUS_DIA_APLIQUE_KEYS[1]).toEqual(getDayApliqueKeys(1));
    expect(SALUS_DIA_APLIQUE_KEYS[2]).toEqual(getDayApliqueKeys(2));
    expect(SALUS_DIA_APLIQUE_KEYS[3]).toEqual(getDayApliqueKeys(3));
  });

  it('groups appliques by bloco within each day', () => {
    for (const group of SALUS_DIA_GROUPS) {
      expect(group.blocos.length).toBeGreaterThan(0);
      // every bloco has at least one aplique
      for (const b of group.blocos) {
        expect(b.apliqueKeys.length).toBeGreaterThan(0);
      }
      // flat list matches concat of blocos
      const flatFromBlocos = group.blocos.flatMap((b) => b.apliqueKeys);
      expect(group.allApliqueKeys).toEqual(flatFromBlocos);
    }
  });

  it('getDayGroup returns null for unknown days', () => {
    expect(getDayGroup(99)).toBeNull();
    expect(getDayGroup(1)?.blocos.length).toBe(4);
    expect(getDayGroup(2)?.blocos.length).toBe(4);
    // Day 3 has 5 blocos, but Finanças (1) and Precificação (2) carry no
    // appliques — SALUS_DIA_GROUPS only lists blocos that produce output.
    expect(getDayGroup(3)?.blocos.length).toBe(3);
    expect(getDayGroup(3)?.blocos.map((b) => b.blocoId)).toEqual([3, 4, 5]);
  });
});
