import { MaterialSolicitado } from "@/components/diagnostico/MateriaisSection";

// Materiais solicitados para validação por pilar
export const materiaisPorPilar: Record<string, MaterialSolicitado[]> = {
  compliance: [
    {
      id: "contrato-social-estatuto",
      categoria: "Documentação Legal",
      nome: "Contrato Social / Estatuto",
      descricao: "Última versão consolidada com alterações",
      obrigatorio: true,
    },
    {
      id: "certidoes-negativas",
      categoria: "Documentação Legal",
      nome: "Certidões Negativas",
      descricao: "Federal, estadual, municipal e trabalhista (últimos 30 dias)",
      obrigatorio: true,
    },
    {
      id: "codigo-de-etica-conduta",
      categoria: "Políticas Internas",
      nome: "Código de Ética/Conduta",
      descricao: "Documento oficial da empresa",
      obrigatorio: false,
    },
    {
      id: "politica-de-privacidade-lgpd",
      categoria: "Políticas Internas",
      nome: "Política de Privacidade (LGPD)",
      descricao: "Documento atualizado conforme legislação",
      obrigatorio: true,
    },
    {
      id: "organograma-atualizado",
      categoria: "Governança",
      nome: "Organograma Atualizado",
      descricao: "Estrutura hierárquica da empresa",
      obrigatorio: true,
    },
  ],
  pessoas: [
    // Materiais de validação não são mais solicitados para Gestão de Pessoas
    // Conforme decisão de produto, este pilar segue o mesmo padrão de Marketing
  ],
  financeiro: [
    {
      id: "dre-dos-ultimos-3-meses",
      categoria: "Demonstrações Contábeis",
      nome: "DRE dos últimos 3 meses",
      descricao: "Ou relatório financeiro equivalente",
      obrigatorio: false,
    },
    {
      id: "estrutura-de-plano-de-contas-financeiro",
      categoria: "Demonstrações Contábeis",
      nome: "Estrutura de Plano de Contas Financeiro",
      descricao: "Plano de contas utilizado pela empresa",
      obrigatorio: false,
    },
    {
      id: "balanco-patrimonial",
      categoria: "Demonstrações Contábeis",
      nome: "Balanço Patrimonial",
      descricao: "Anual",
      obrigatorio: false,
    },
    {
      id: "demonstrativo-de-faturamento-mensal",
      categoria: "Faturamento",
      nome: "Demonstrativo de faturamento mensal",
      descricao: "Histórico de faturamento",
      obrigatorio: false,
    },
    {
      id: "estrutura-de-custos-fixos-e-variaveis",
      categoria: "Custos e Despesas",
      nome: "Estrutura de custos fixos e variáveis",
      descricao: "Detalhamento por categoria",
      obrigatorio: false,
    },
    {
      id: "controle-de-fluxo-de-caixa",
      categoria: "Fluxo de Caixa",
      nome: "Controle de fluxo de caixa",
      descricao: "Realizado e projetado",
      obrigatorio: false,
    },
    {
      id: "precificacao-dos-produtos-servicos",
      categoria: "Precificação",
      nome: "Precificação dos produtos/serviços",
      descricao: "Tabela de preços e metodologia",
      obrigatorio: false,
    },
    {
      id: "margem-por-produto",
      categoria: "Precificação",
      nome: "Margem por produto",
      descricao: "Se houver análise de margem",
      obrigatorio: false,
    },
    {
      id: "contratos-ou-modelos-de-comissionamento",
      categoria: "Comercial",
      nome: "Contratos ou modelos de comissionamento",
      descricao: "Políticas de comissão vigentes",
      obrigatorio: false,
    },
    {
      id: "relatorios-de-inadimplencia",
      categoria: "Controles",
      nome: "Relatórios de inadimplência",
      descricao: "Aging de recebíveis",
      obrigatorio: false,
    },
    {
      id: "projecoes-financeiras",
      categoria: "Planejamento",
      nome: "Projeções financeiras",
      descricao: "Se houver projeções futuras",
      obrigatorio: false,
    },
    {
      id: "orcamento",
      categoria: "Planejamento",
      nome: "Orçamento",
      descricao: "Orçamento anual da empresa",
      obrigatorio: false,
    },
  ],
  vendas: [
    // IMPORTANTE: conforme documento atualizado do Diagnóstico de Vendas/Comercial,
    // NÃO há etapa de "Materiais solicitados" para este pilar.
  ],
  processos: [
    // IMPORTANTE: conforme documentação oficial do Diagnóstico de Processos,
    // NÃO há etapa de "Materiais solicitados" para este pilar.
  ],
  marketing: [
    // IMPORTANTE: conforme documentação oficial do Diagnóstico de Marketing,
    // NÃO há etapa de “Materiais solicitados” para este pilar.
  ],
};

// Função para buscar materiais de um pilar
export function getMateriaisPorPilar(pilarSlug: string): MaterialSolicitado[] {
  return materiaisPorPilar[pilarSlug] || [];
}
