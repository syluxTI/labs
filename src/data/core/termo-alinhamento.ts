/**
 * Source text for the CORE Termo de Alinhamento.
 *
 * Derived from the "LIMITES DA METODOLOGIA" document. Treat this file as the
 * single source of truth for the document shown in the UI. Legal should
 * review before first-client signing.
 */

export interface TermClause {
  id: string;
  title: string;
  body: string;
}

export const TERMO_ALINHAMENTO_CLAUSES: TermClause[] = [
  {
    id: "escopo",
    title: "Limite de escopo",
    body: "O CORE atua em, no máximo, dois pilares do negócio por ciclo. A definição dos pilares ocorre após diagnóstico estruturado e validação de impacto.",
  },
  {
    id: "atuacao",
    title: "Limite de atuação",
    body: "O CORE não executa atividades operacionais. A atuação está restrita a diagnóstico, direcionamento estratégico, estruturação de sistemas, definição de processos e acompanhamento da execução.",
  },
  {
    id: "responsabilidade",
    title: "Limite de responsabilidade",
    body: "O CORE opera sob modelo de corresponsabilidade. O cliente é responsável pela execução das ações definidas, pela disciplina e pela disponibilização de recursos e equipe.",
  },
  {
    id: "suporte",
    title: "Limite de suporte",
    body: "O suporte oferecido é de natureza estratégica e orientativa. Inclui reuniões periódicas, análise de indicadores e direcionamento. Não inclui atendimento contínuo sob demanda nem execução de tarefas.",
  },
  {
    id: "personalizacao",
    title: "Limite de personalização",
    body: "A metodologia é fixa e não sofre alterações estruturais. A aplicação é adaptada à realidade do cliente, respeitando contexto, maturidade e recursos disponíveis.",
  },
  {
    id: "prioridade",
    title: "Limite de prioridade",
    body: "Durante o ciclo, a atuação segue estritamente o plano definido. Demandas fora do escopo podem ser avaliadas em ciclos futuros, mas não são priorizadas no ciclo vigente.",
  },
  {
    id: "prazo",
    title: "Limite de prazo",
    body: "O CORE opera com ciclos definidos e delimitados: ciclo completo de 6 meses. O prazo não é flexível em função de atrasos operacionais do cliente.",
  },
  {
    id: "envolvimento",
    title: "Limite de envolvimento",
    body: "A participação ativa do cliente é obrigatória: envolvimento do dono, participação dos responsáveis pelas áreas, presença nas reuniões e execução das ações definidas.",
  },
  {
    id: "expansao",
    title: "Limite de expansão de escopo",
    body: "Qualquer atividade fora do escopo definido não está incluída no programa, não será executada dentro do ciclo vigente e exige avaliação e possível novo acordo.",
  },
  {
    id: "garantia",
    title: "Limite de garantia de resultado",
    body: "O CORE não garante resultados financeiros, comerciais ou operacionais específicos. A metodologia garante clareza, estrutura, direcionamento e acompanhamento. Os resultados são consequência da aplicação consistente das orientações.",
  },
];
