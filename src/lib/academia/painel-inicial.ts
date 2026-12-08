/**
 * Quais painéis da trilha nascem abertos.
 *
 * Com disciplinas e módulos recolhíveis, a tela precisa escolher entre dois
 * erros: abrir tudo (uma parede de texto num curso de seis meses) ou abrir nada
 * (o aluno tem que caçar onde parou). A saída é abrir exatamente o caminho até
 * a aula atual — e nada além dele.
 *
 * A regra fica aqui, fora do componente, porque é ela que decide o que o aluno
 * vê ao entrar; dentro do JSX ninguém a testa.
 */

interface AulaMin {
  id: string;
}
interface ModuloMin {
  id: string;
  aulas: AulaMin[];
}
interface DisciplinaMin {
  id: string;
  modulos: ModuloMin[];
}

export interface PaineisIniciais {
  disciplinas: Set<string>;
  modulos: Set<string>;
}

/** Onde a aula mora, ou null se ela não estiver na árvore. */
export function localizarAula(
  disciplinas: DisciplinaMin[] | undefined,
  aulaId: string | null | undefined,
): { disciplina: string; modulo: string } | null {
  if (!aulaId) return null;
  for (const d of disciplinas ?? []) {
    for (const m of d.modulos) {
      if (m.aulas.some((a) => a.id === aulaId)) {
        return { disciplina: d.id, modulo: m.id };
      }
    }
  }
  return null;
}

export function paineisIniciais(
  disciplinas: DisciplinaMin[] | undefined,
  proximaAulaId: string | null | undefined,
  disciplinaLiberada: (id: string) => boolean,
): PaineisIniciais {
  const onde = localizarAula(disciplinas, proximaAulaId);
  if (onde) {
    return { disciplinas: new Set([onde.disciplina]), modulos: new Set([onde.modulo]) };
  }

  // Sem aula em curso — curso recém-aberto, ou tudo concluído. Abre a primeira
  // disciplina liberada e o primeiro módulo dela, para a tela não nascer
  // inteira fechada, que é a pior primeira impressão possível.
  const primeira = (disciplinas ?? []).find((d) => disciplinaLiberada(d.id));
  if (!primeira) return { disciplinas: new Set(), modulos: new Set() };

  return {
    disciplinas: new Set([primeira.id]),
    modulos: new Set(primeira.modulos.slice(0, 1).map((m) => m.id)),
  };
}
