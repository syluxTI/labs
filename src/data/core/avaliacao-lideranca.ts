/**
 * Instrument da Avaliação de Maturidade de Liderança CORE.
 * 20 afirmações Likert 1-5 em 5 blocos.
 * Derivado do doc AVALIAÇÃO DE MATURIDADE DE LIDERANÇA.docx.
 *
 * Score total: 0-100. Faixas:
 *   80-100: alto    → progressão ao próximo ciclo
 *   60-79:  médio   → condicional, plano de aceleração
 *   40-59:  baixo   → permanência + plano estruturado
 *   0-39:   crítico → reavaliação de alocação
 */

export interface LiderancaBlock {
  id: string;
  title: string;
  description: string;
  affirmations: Array<{ id: string; text: string }>;
}

export const AVALIACAO_LIDERANCA_BLOCKS: LiderancaBlock[] = [
  {
    id: "execucao",
    title: "Execução e Comportamento",
    description:
      "Comportamento básico do líder frente a execução, pressão e responsabilidade.",
    affirmations: [
      {
        id: "exec-1",
        text: "Aceita diagnósticos externos e ajusta sua atuação quando necessário.",
      },
      {
        id: "exec-2",
        text: "Mantém consistência na execução das rotinas, independentemente de resultados imediatos.",
      },
      {
        id: "exec-3",
        text: "Assume responsabilidade pelos resultados sem transferir culpa.",
      },
      {
        id: "exec-4",
        text: "Comunica metas e mudanças com clareza à equipe.",
      },
    ],
  },
  {
    id: "estrutura",
    title: "Estrutura e Gestão",
    description: "Indicadores financeiros, processos, responsabilidades, rotina.",
    affirmations: [
      {
        id: "estr-1",
        text: "Acompanha indicadores financeiros (DRE, caixa, margem) para decisões.",
      },
      { id: "estr-2", text: "Possui processos mapeados e estruturados." },
      {
        id: "estr-3",
        text: "Define claramente responsabilidades da equipe (ex: RACI).",
      },
      {
        id: "estr-4",
        text: "Monitora KPIs com frequência definida.",
      },
    ],
  },
  {
    id: "performance",
    title: "Performance",
    description: "Gestão orientada a resultado.",
    affirmations: [
      {
        id: "perf-1",
        text: "Define metas claras e mensuráveis para a equipe.",
      },
      {
        id: "perf-2",
        text: "Realiza cobrança estruturada com critérios e frequência definidos.",
      },
      {
        id: "perf-3",
        text: "Utiliza dados para tomada de decisão.",
      },
      {
        id: "perf-4",
        text: "Realiza melhorias contínuas nos processos com base em dados.",
      },
    ],
  },
  {
    id: "estrategia",
    title: "Estratégia e Escala",
    description: "Visão de longo prazo, delegação, governança.",
    affirmations: [
      {
        id: "estrat-1",
        text: "Possui visão estratégica clara (12–36 meses).",
      },
      { id: "estrat-2", text: "Desenvolve líderes dentro da equipe." },
      {
        id: "estrat-3",
        text: "Delegação inclui decisões, não apenas tarefas.",
      },
      {
        id: "estrat-4",
        text: "O negócio/área opera com autonomia sem sua presença constante.",
      },
    ],
  },
  {
    id: "aderencia",
    title: "Aderência ao Papel",
    description: "Técnica, referência e evolução.",
    affirmations: [
      {
        id: "ader-1",
        text: "Domina tecnicamente os processos da sua área.",
      },
      {
        id: "ader-2",
        text: "É reconhecido pela equipe como referência de liderança.",
      },
      {
        id: "ader-3",
        text: "Toma decisões alinhadas à estratégia do negócio.",
      },
      {
        id: "ader-4",
        text: "Demonstra evolução consistente como líder.",
      },
    ],
  },
];

export function computeLiderancaScore(
  scores: Record<string, number>,
): { total: number; by_block: Record<string, number>; faixa: "alto" | "medio" | "baixo" | "critico"; recomendacao: string } {
  const by_block: Record<string, number> = {};
  let answered = 0;
  let sum = 0;
  for (const block of AVALIACAO_LIDERANCA_BLOCKS) {
    let blockSum = 0;
    let blockCount = 0;
    for (const aff of block.affirmations) {
      const v = scores[aff.id];
      if (typeof v === "number" && v >= 1 && v <= 5) {
        blockSum += v;
        blockCount++;
        sum += v;
        answered++;
      }
    }
    // Block max = 4 affirmations × 5 = 20. Normalize to 0-20.
    by_block[block.id] = blockSum;
  }
  // Total max = 20 affirmations × 5 = 100.
  const total = (sum / 100) * 100; // already 0-100 since max is 100

  let faixa: "alto" | "medio" | "baixo" | "critico";
  let recomendacao: string;
  if (total >= 80) {
    faixa = "alto";
    recomendacao =
      "Perfil consolidado. Candidato a progressão ao próximo ciclo de maturidade.";
  } else if (total >= 60) {
    faixa = "medio";
    recomendacao =
      "Perfil em desenvolvimento. Manter no ciclo com plano de aceleração pontual.";
  } else if (total >= 40) {
    faixa = "baixo";
    recomendacao =
      "Competências insuficientes para o ciclo. Permanência com plano de desenvolvimento estruturado.";
  } else {
    faixa = "critico";
    recomendacao =
      "Perfil incompatível com as exigências do ciclo. Revisar alocação e avaliar reposicionamento.";
  }

  // Guard against "no answers yet".
  if (answered === 0) {
    return { total: 0, by_block, faixa: "critico", recomendacao: "" };
  }

  return { total, by_block, faixa, recomendacao };
}
