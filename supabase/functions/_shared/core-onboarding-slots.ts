/**
 * Deno-side lookup of `core.onboarding_documents.slot` → metadata.
 * Mirrors `src/data/core/onboarding-documents.ts` — keep in sync when
 * slots are added/renamed. The DB CHECK constraint on `slot` is the
 * authoritative list; this file only provides the runtime mapping the
 * `core-analyze-document` edge function needs (pilar for routing the
 * agent prompt, label for the user-facing context).
 */
export type CorePilar = "financeiro" | "gestao" | "pessoas" | "receita" | "operacao";

export interface OnboardingSlotMeta {
  id: string;
  pilar: CorePilar;
  label: string;
}

export const ONBOARDING_SLOT_LOOKUP: Record<string, OnboardingSlotMeta> = {
  // ── Financeiro ──
  fluxo_de_caixa: { id: "fluxo_de_caixa", pilar: "financeiro", label: "Fluxo de caixa dos últimos 3 meses" },
  balanco: { id: "balanco", pilar: "financeiro", label: "Balanço" },
  dre: { id: "dre", pilar: "financeiro", label: "DRE dos últimos 3 meses" },
  contas_pagar_receber: { id: "contas_pagar_receber", pilar: "financeiro", label: "Contas a pagar e a receber" },
  relatorio_inadimplencia: { id: "relatorio_inadimplencia", pilar: "financeiro", label: "Relatório de inadimplência" },
  folha_pagamento: { id: "folha_pagamento", pilar: "financeiro", label: "Folha de pagamento" },

  // ── Gestão ──
  dashboards_indicadores: { id: "dashboards_indicadores", pilar: "gestao", label: "Dashboards ou painéis de indicadores" },
  relatorios_area: { id: "relatorios_area", pilar: "gestao", label: "Relatórios da área" },
  atas_pautas_reunioes: { id: "atas_pautas_reunioes", pilar: "gestao", label: "Atas e pautas de reunião" },
  planos_acao: { id: "planos_acao", pilar: "gestao", label: "Planos de ação em andamento" },
  planejamento_semanal_area: { id: "planejamento_semanal_area", pilar: "gestao", label: "Planejamento semanal da área" },
  quadro_tarefas_gestao: { id: "quadro_tarefas_gestao", pilar: "gestao", label: "Quadro de tarefas ou sistema de gestão" },
  historico_pendencias_prazos: { id: "historico_pendencias_prazos", pilar: "gestao", label: "Histórico de pendências e prazos" },
  prints_execucao_recente: { id: "prints_execucao_recente", pilar: "gestao", label: "Prints de execução recente" },

  // ── Pessoas ──
  contratos_pj_clt: { id: "contratos_pj_clt", pilar: "pessoas", label: "Contratos de trabalho PJ ou CLT" },
  organograma_empresa: { id: "organograma_empresa", pilar: "pessoas", label: "Organograma da empresa" },
  lista_equipe_cargos_salarios: { id: "lista_equipe_cargos_salarios", pilar: "pessoas", label: "Lista da equipe com funções e salários" },
  metas_colaborador_entregas: { id: "metas_colaborador_entregas", pilar: "pessoas", label: "Metas por colaborador e planilhas de entregas" },
  indicadores_rh: { id: "indicadores_rh", pilar: "pessoas", label: "Indicadores de RH" },
  avaliacoes_performance: { id: "avaliacoes_performance", pilar: "pessoas", label: "Avaliações de performance" },
  material_onboarding: { id: "material_onboarding", pilar: "pessoas", label: "Material de onboarding e integração" },
  historico_desligamentos: { id: "historico_desligamentos", pilar: "pessoas", label: "Histórico de desligamentos" },
  modelo_ata_feedbacks: { id: "modelo_ata_feedbacks", pilar: "pessoas", label: "Modelo de ata ou registro de feedbacks" },

  // ── Receita ──
  crm_leads_30d: { id: "crm_leads_30d", pilar: "receita", label: "CRM com histórico de leads dos últimos 30 dias" },
  funil_vendas_atual: { id: "funil_vendas_atual", pilar: "receita", label: "Funil de vendas atual" },
  taxa_conversao: { id: "taxa_conversao", pilar: "receita", label: "Taxa de conversão" },
  canais_investimento_marketing: { id: "canais_investimento_marketing", pilar: "receita", label: "Canais ativos e investimento em marketing" },
  icp_persona: { id: "icp_persona", pilar: "receita", label: "Definição de ICP ou persona" },
  relatorios_retencao_valor_cliente: { id: "relatorios_retencao_valor_cliente", pilar: "receita", label: "Relatórios de retenção e valor do cliente" },

  // ── Operação ──
  fluxos_processos_operacionais: { id: "fluxos_processos_operacionais", pilar: "operacao", label: "Fluxos e processos operacionais" },
  pops_fluxogramas_internos: { id: "pops_fluxogramas_internos", pilar: "operacao", label: "POPs e fluxogramas de processos internos" },
  checklists_execucao: { id: "checklists_execucao", pilar: "operacao", label: "Checklists de execução operacional" },
  registros_atividades: { id: "registros_atividades", pilar: "operacao", label: "Registros de atividades" },
  prazos_entrega: { id: "prazos_entrega", pilar: "operacao", label: "Prazos de entrega por tipo de serviço ou produto" },
  registros_retrabalho_reclamacoes: { id: "registros_retrabalho_reclamacoes", pilar: "operacao", label: "Registros de retrabalho ou reclamações" },
  indicadores_qualidade: { id: "indicadores_qualidade", pilar: "operacao", label: "Indicadores de qualidade" },
  metas_area_individuais: { id: "metas_area_individuais", pilar: "operacao", label: "Metas individuais ou da área" },
  indicadores_area: { id: "indicadores_area", pilar: "operacao", label: "Indicadores da área" },
};
