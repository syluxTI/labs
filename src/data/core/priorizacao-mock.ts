/**
 * Demo fallback for the Priorização screen.
 *
 * Used only when the page can't resolve real data AND the viewer is allowed
 * to see sample data (staff, or `?demo=1`) — see `resolvePriorizacaoView`.
 * Every section is stamped `source: "mock"` so the UI labels it as an example
 * rather than passing it off as the client's own diagnosis.
 *
 * The figures mirror `docs/core/core-platform-v2.html#pg-prio` so the built
 * page can be compared against the design reference side by side.
 */

import type { PriorizacaoViewModel } from "@/lib/core/priorizacao-view";
import {
  SUSTENTACAO_CHIP,
  VIABILIDADE_CHIP,
  impactoChip,
} from "@/lib/core/priorizacao-view";

export const PRIORIZACAO_MOCK: PriorizacaoViewModel = {
  source: "mock",
  header: {
    faseLabel: "Fase 3 — Priorização",
    subtitulo: "Ciclo 1 · Exemplo de como esta tela fica quando o ciclo fecha",
    statusLabel: "Prévia · dados de exemplo",
    statusTone: "neutral",
  },

  viabilidade: {
    headline: {
      total: 16,
      min: 5,
      max: 25,
      classification: "viavel",
      chipLabel: VIABILIDADE_CHIP.viavel.label,
      tone: VIABILIDADE_CHIP.viavel.tone,
      caption: "Clareza + Acesso + Decisão + Execução + Aderência",
    },
    pills: [
      { key: "clareza", label: "Clareza", value: 3, max: 5 },
      { key: "acesso", label: "Acesso", value: 4, max: 5 },
      { key: "decisao", label: "Decisão", value: 3, max: 5 },
      { key: "execucao", label: "Execução", value: 3, max: 5 },
      { key: "aderencia", label: "Aderência", value: 3, max: 5 },
    ],
    source: "mock",
  },

  sustentacao: {
    headline: {
      total: 46,
      min: 15,
      max: 75,
      classification: "funcional",
      chipLabel: SUSTENTACAO_CHIP.funcional.label,
      tone: SUSTENTACAO_CHIP.funcional.tone,
      caption: "Centralização + Responsabilidade + Cap. crescimento",
    },
    bars: [
      {
        key: "centralizacao",
        label: "Centralização",
        value: 19,
        max: 25,
        tone: SUSTENTACAO_CHIP.funcional.tone,
      },
      {
        key: "responsabilidade",
        label: "Responsabilidade",
        value: 15,
        max: 25,
        tone: SUSTENTACAO_CHIP.funcional.tone,
      },
      {
        key: "capacidade_crescimento",
        label: "Cap. crescimento",
        value: 12,
        max: 25,
        tone: SUSTENTACAO_CHIP.funcional.tone,
      },
    ],
    source: "mock",
  },

  pilares: {
    principal: {
      pilar: "operacao",
      label: "Operação",
      role: "principal",
      cicloLabel: "Ciclo 1",
      impactoTotal: 17,
      impactoLabel: impactoChip(17).label,
      impactoTone: impactoChip(17).tone,
      viabilidadeTotal: 16,
      motivo: "Impacto imediato em entrega e margem.",
    },
    secundario: {
      pilar: "gestao",
      label: "Gestão",
      role: "secundario",
      cicloLabel: "Ciclo 1",
      impactoTotal: 15,
      impactoLabel: impactoChip(15).label,
      impactoTone: impactoChip(15).tone,
      viabilidadeTotal: 16,
      motivo: "Interdependência direta com Operação.",
    },
    excluidos: [
      {
        pilar: "receita",
        label: "Receita",
        badgeLabel: "Excluído — Ciclo 1 · Revisão no Ciclo 2",
        motivo:
          "Instabilidade de receita é sintoma de Operação sem padrão de entrega. Atuar em aquisição sobre base desestruturada amplifica o problema. Candidato após consolidação operacional.",
      },
      {
        pilar: "pessoas",
        label: "Pessoas",
        badgeLabel: "Excluído — Ciclo 1 · Revisão no Ciclo 2",
        motivo:
          "Problema de sistema, não de pessoa. Rotatividade e falta de clareza de função são consequência de Operação desestruturada. Se Operação estabilizar, Pessoas é candidato no Ciclo 2.",
      },
    ],
    source: "mock",
  },

  arvore: {
    nodes: [
      {
        id: "mock-operacao",
        pilar: "operacao",
        pilarLabel: "Operação",
        sintoma: {
          titulo: "Entrega inconsistente · Dependência do dono",
          texto:
            "Retrabalho ~40% · Prazo estourado ~38% · Qualidade varia por quem executa",
        },
        estrutura: {
          titulo: "Sem processos · Sem papéis definidos",
          texto:
            "Operação por memória individual · Nenhum processo crítico documentado",
        },
        causaRaiz: {
          titulo: "Gestão sem indicadores · Decisão por percepção",
          texto:
            "Sem KPI não há desvio · Sem desvio não há correção · Dono decide por urgência",
        },
      },
    ],
    notas: null,
    source: "mock",
  },

  narrativa: {
    paragrafos: [
      "Operação foi escolhida porque é onde a perda é maior, mais mensurável e mais imediata — retrabalho e prazo afetam diretamente a margem e a retenção de clientes. Gestão foi incluída porque sem indicadores e rotina de acompanhamento, as melhorias operacionais não seriam monitoradas e o ciclo viraria execução sem controle.",
      "Receita e Pessoas foram excluídos não por serem irrelevantes, mas porque atacá-los agora seria tratar consequências sem resolver estrutura. O CORE trabalha no que resolve a causa — o resto se beneficia como efeito.",
    ],
    riscos: [
      "Dono volta a operar no detalhe e reabsorve o gargalo que a estrutura deveria cobrir.",
      "Documentar processo sem alguém responsável por mantê-lo vira papel morto em 60 dias.",
    ],
    proximosPassos: [
      "Mapear os 3 processos críticos de entrega e nomear um dono para cada.",
      "Definir os KPIs de entrega (retrabalho, prazo, qualidade) e a rotina quinzenal de leitura.",
      "Fechar o Termo de Ownership com os líderes dos dois pilares.",
    ],
    source: "mock",
  },

  sintese: {
    dadosRevelam:
      "A empresa opera no limite do dono: retrabalho em ~40% dos casos e prazo estourado em ~38% das entregas. A causa é estrutural, nenhum processo crítico documentado e nenhum KPI ativo.",
    coreVaiAtacar:
      "O Ciclo 1 concentra esforço em Operação e Gestão, os dois pilares com impacto direto em margem e dependência do dono. Três processos documentados e cinco KPIs com revisão quinzenal.",
    mudaComoConsequencia:
      "Pessoas ganha clareza de função como efeito do RACI, Financeiro recupera margem pela queda do retrabalho e Receita passa a ter base de entrega estável.",
  },

  confianca: {
    level: "media",
    computedAt: null,
    computedByModel: null,
    reportGeneratedAt: null,
    reportModel: null,
    warnings: [],
    desempatePorEfeitoDominio: false,
    travado: false,
    corte: "2pilares-4krs",
    corteLabel: "2 pilares · 4 KRs",
    subcriterios: null,
  },
};
