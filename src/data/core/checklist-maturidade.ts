import type { Pilar } from "@/lib/core-methodology";

/**
 * Affirmations composing the Checklist de Maturidade CORE.
 * One group per pilar; each affirmation is answered on the Likert scale 1–5.
 *
 * Wording is illustrative and should be refined by the business team before
 * first-client launch. The structure is the contract the UI depends on.
 */
export interface MaturityAffirmation {
  id: string;
  text: string;
}

export interface MaturityPilarSection {
  pilar: Pilar;
  affirmations: MaturityAffirmation[];
}

export const CHECKLIST_MATURIDADE: MaturityPilarSection[] = [
  {
    pilar: "gestao",
    affirmations: [
      {
        id: "gestao-1",
        text: "Acompanho indicadores financeiros do negócio (DRE, fluxo de caixa, margem).",
      },
      {
        id: "gestao-2",
        text: "Tenho uma rotina definida de reuniões de gestão com cadência fixa.",
      },
      {
        id: "gestao-3",
        text: "As decisões estratégicas são tomadas com base em dados, não em percepção.",
      },
      {
        id: "gestao-4",
        text: "Possuo metas claras, mensuráveis e com prazo definido.",
      },
      {
        id: "gestao-5",
        text: "Tenho visibilidade consolidada da performance de todas as áreas.",
      },
    ],
  },
  {
    pilar: "pessoas",
    affirmations: [
      {
        id: "pessoas-1",
        text: "Existe um organograma claro com responsabilidades documentadas.",
      },
      {
        id: "pessoas-2",
        text: "Cada área tem um responsável formal que responde pela entrega.",
      },
      {
        id: "pessoas-3",
        text: "Tenho processos documentados para substituir qualquer pessoa-chave.",
      },
      {
        id: "pessoas-4",
        text: "Acompanho performance individual com base em indicadores.",
      },
      {
        id: "pessoas-5",
        text: "Tenho processo estruturado de contratação e avaliação.",
      },
    ],
  },
  {
    pilar: "operacao",
    affirmations: [
      {
        id: "operacao-1",
        text: "Os processos críticos estão mapeados e padronizados.",
      },
      {
        id: "operacao-2",
        text: "Consigo aumentar o volume de entrega sem perda de qualidade.",
      },
      {
        id: "operacao-3",
        text: "Há controle de retrabalho e erros operacionais.",
      },
      {
        id: "operacao-4",
        text: "O tempo entre venda e entrega é previsível.",
      },
      {
        id: "operacao-5",
        text: "A operação roda sem minha intervenção direta.",
      },
    ],
  },
  {
    pilar: "receita",
    affirmations: [
      {
        id: "receita-1",
        text: "Tenho previsibilidade de faturamento mensal.",
      },
      {
        id: "receita-2",
        text: "Existe um funil comercial definido com métricas por etapa.",
      },
      {
        id: "receita-3",
        text: "A taxa de conversão do funil é acompanhada e atua sobre ela.",
      },
      {
        id: "receita-4",
        text: "O ticket médio e o ciclo de venda são conhecidos e otimizados.",
      },
      {
        id: "receita-5",
        text: "Existe estratégia de aquisição consistente além de indicação.",
      },
    ],
  },
];
