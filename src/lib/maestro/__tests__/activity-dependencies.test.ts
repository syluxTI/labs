import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  dependentsOf,
  dependentHref,
  hasBlockingDependents,
  capstonesFor,
  allDependencyKeys,
} from '../activity-dependencies';
import { locateActivity } from '../activity-catalog';
import { activityRegistry } from '@/components/maestro/activities/registry';
import { PLAYBOOK_SOURCE_KEYS } from '../playbook-sources';
import { PLANEJAMENTO_SOURCE_KEYS } from '../planejamento-sources';

describe('activity-dependencies — integridade do mapa', () => {
  // Sem isto, um rename de currículo apodrece o mapa em silêncio: o diálogo de
  // skip simplesmente pararia de avisar sobre a dependência, sem erro nenhum.
  it('toda key citada existe no registry de atividades', () => {
    const orphans = allDependencyKeys().filter((k) => !activityRegistry[k]);
    expect(orphans).toEqual([]);
  });

  // Toda atividade dependente precisa ser alcançável pelo diálogo: ou está
  // embutida num bloco do programa, ou declara um href próprio (caso do Script
  // de vendas, que tem página dedicada).
  it('todo dependente é alcançável por link', () => {
    const unreachable: string[] = [];
    for (const key of allDependencyKeys()) {
      for (const dep of dependentsOf(key)) {
        if (!dependentHref(dep)) unreachable.push(dep.activityKey);
      }
    }
    expect(unreachable).toEqual([]);
  });

  it('a atividade-fonte em si está localizável no programa', () => {
    const sources = allDependencyKeys().filter((k) => dependentsOf(k).length > 0);
    expect(sources.filter((k) => !locateActivity(k))).toEqual([]);
  });

  it('nenhuma atividade depende de si mesma', () => {
    for (const key of allDependencyKeys()) {
      expect(dependentsOf(key).map((d) => d.activityKey)).not.toContain(key);
    }
  });

  it('não repete o mesmo dependente na mesma fonte', () => {
    for (const key of allDependencyKeys()) {
      const keys = dependentsOf(key).map((d) => d.activityKey);
      expect(keys.length).toBe(new Set(keys).size);
    }
  });
});

describe('activity-dependencies — arestas reais', () => {
  it('Posicionamento alimenta as 6 atividades de marketing que declaram POSICIONAMENTO_SOURCE', () => {
    const deps = dependentsOf('bloco-4-posicionamento').map((d) => d.activityKey).sort();
    expect(deps).toEqual(
      [
        'mkt-bloco-4-canais-midia',
        'mkt-bloco-4-ia-anuncios',
        'mkt-bloco-5-email-nutricao',
        'mkt-bloco-5-isca-digital',
        'mkt-bloco-5-oferta-irresistivel',
        'mkt-bloco-5-stack-marketing',
      ].sort(),
    );
  });

  // A aresta do mapa tem que continuar batendo com o que os componentes
  // realmente declaram — é o ponto onde a duplicação apodreceria.
  it('a lista do Posicionamento bate com quem declara POSICIONAMENTO_SOURCE no código', () => {
    const dir = resolve(__dirname, '../../../components/maestro/activities');
    const declared = dependentsOf('bloco-4-posicionamento').map((d) => d.activityKey).sort();
    const found: string[] = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith('Activity.tsx'))) {
      const src = readFileSync(resolve(dir, file), 'utf8');
      if (!src.includes('POSICIONAMENTO_SOURCE')) continue;
      const m = src.match(/const ACTIVITY_KEY = '([^']+)'/);
      if (m) found.push(m[1]);
    }
    expect(found.sort()).toEqual(declared);
  });

  it('Script de vendas depende do ICP por output e é bloqueante', () => {
    const deps = dependentsOf('vendas-bloco-3-icp');
    expect(deps.map((d) => d.activityKey)).toEqual(['vendas-bloco-3-script-vendas']);
    expect(deps[0].via).toBe('output');
    expect(hasBlockingDependents('vendas-bloco-3-icp')).toBe(true);
  });

  it('dependência só por campo não é bloqueante', () => {
    expect(hasBlockingDependents('bloco-4-posicionamento')).toBe(false);
  });

  it('atividade sem dependentes devolve lista vazia', () => {
    expect(dependentsOf('bloco-3-missao')).toEqual([]);
    expect(dependentsOf('chave-que-nao-existe')).toEqual([]);
  });
});

describe('activity-dependencies — capstones', () => {
  it('capstonesFor concorda com as listas-fonte', () => {
    for (const k of PLAYBOOK_SOURCE_KEYS) {
      expect(capstonesFor(k)).toContain('playbook');
    }
    for (const k of PLANEJAMENTO_SOURCE_KEYS) {
      expect(capstonesFor(k)).toContain('planejamento');
    }
  });

  it('atividade fora das listas-fonte não alimenta capstone nenhum', () => {
    expect(capstonesFor('chave-que-nao-existe')).toEqual([]);
  });
});
