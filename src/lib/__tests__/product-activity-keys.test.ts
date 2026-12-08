import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { describe, it, expect } from 'vitest';

import { atlasProgram } from '@/data/atlas/program';
import { salusProgram } from '@/data/salus/program';
import { ATLAS_CUSTOM_ACTIVITIES } from '@/components/atlas/activities/registry';
import { SALUS_CUSTOM_ACTIVITIES } from '@/components/salus/activities/registry';
import type { ProgramDay } from '@/data/maestro/types';

// Guarda contra a deriva que quebrou o /atlas/dia/1/bloco/4 em produção.
//
// Uma atividade custom declara a própria chave DUAS vezes: no registry
// (activity_key -> componente) e de novo dentro do componente, no `const
// ACTIVITY_KEY` que ele usa para buscar a definition e a submissão. Quando um
// bloco é renumerado (d1-b5-* -> d1-b4-*), é fácil trocar a do registry e
// esquecer a de dentro. Nada estoura: useActivityDefinition não acha a
// definition, o componente aborta em `!def` e a atividade some da página sem
// erro no console. Só se percebe abrindo a tela.
//
// Estes testes fecham as duas pontas:
//   1. toda chave declarada no componente existe no programa;
//   2. toda chave do registry que é do próprio produto existe no programa.
//
// (2) ignora as chaves embutidas do Maestro — `bloco-*`, `vendas-*`, `mkt-*`.
// Elas são mapeadas de propósito mesmo quando saem do programa, porque o
// mesmo componente serve o Maestro; é o que o /pulso faz desde o BRL-352.

function programKeys(program: ProgramDay[]): Set<string> {
  const keys = new Set<string>();
  for (const day of program) {
    for (const bloco of day.blocos) {
      for (const block of bloco.blocks) {
        if (block.type === 'activity') keys.add(block.activity_key);
      }
    }
  }
  return keys;
}

/** Lê o `const ACTIVITY_KEY = '...'` de cada componente do diretório. */
function hardcodedKeys(dir: string): Array<{ file: string; key: string }> {
  const abs = resolve(__dirname, '../../..', dir);
  const out: Array<{ file: string; key: string }> = [];
  for (const file of readdirSync(abs)) {
    if (!file.endsWith('Activity.tsx')) continue;
    const src = readFileSync(resolve(abs, file), 'utf-8');
    const m = src.match(/^const ACTIVITY_KEY = '([^']+)';$/m);
    if (m) out.push({ file, key: m[1] });
  }
  return out;
}

const PRODUTOS = [
  {
    nome: 'Atlas',
    program: atlasProgram,
    registry: ATLAS_CUSTOM_ACTIVITIES,
    dir: 'src/components/atlas/activities',
  },
  {
    nome: 'Pulso',
    program: salusProgram,
    registry: SALUS_CUSTOM_ACTIVITIES,
    dir: 'src/components/salus/activities',
  },
] as const;

describe.each(PRODUTOS)('$nome · chaves das atividades custom', ({ program, registry, dir }) => {
  it('a chave hardcoded em cada componente existe no programa', () => {
    const doPrograma = programKeys(program);
    for (const { file, key } of hardcodedKeys(dir)) {
      expect(
        doPrograma.has(key),
        `${file} busca a definition '${key}', que não existe no programa. ` +
          `Renumerou um bloco e esqueceu o const ACTIVITY_KEY? A atividade some da tela sem erro.`,
      ).toBe(true);
    }
  });

  it('a chave hardcoded bate com a que o registry mapeia para o componente', () => {
    for (const { file, key } of hardcodedKeys(dir)) {
      const componente = file.replace('.tsx', '');
      const noRegistry = Object.entries(registry)
        .filter(([, C]) => C.name === componente)
        .map(([k]) => k);
      if (noRegistry.length === 0) continue; // não está no registry: nada a comparar
      expect(
        noRegistry,
        `${file} usa ACTIVITY_KEY='${key}' mas o registry o mapeia em ${noRegistry.join(', ')}.`,
      ).toContain(key);
    }
  });

  it('toda chave própria do produto no registry existe no programa', () => {
    const doPrograma = programKeys(program);
    const proprias = Object.keys(registry).filter((k) => /^d\d-b\d-/.test(k));
    for (const key of proprias) {
      expect(
        doPrograma.has(key),
        `O registry mapeia '${key}', que não existe mais no programa — entrada órfã.`,
      ).toBe(true);
    }
  });
});
