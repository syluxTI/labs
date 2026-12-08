/**
 * "Documentos Frios" (cold-data documents) the cliente uploads during
 * Onboarding so the consultor walks into the entrevista with data on the
 * table.
 *
 * Slots are organized into the 5 BRL-27 pillars (Financeiro, Gestão,
 * Pessoas, Receita, Operação). Required slots block the engagement from
 * advancing.
 *
 * Slot IDs are the source of truth for the `slot` column in
 * `core.onboarding_documents` — keep them in sync with the CHECK constraint
 * in the latest onboarding-documents migration.
 */

export type OnboardingSectionId =
  | "financeiro"
  | "gestao"
  | "pessoas"
  | "receita"
  | "operacao";

export interface OnboardingSection {
  id: OnboardingSectionId;
  label: string;
  short: string;
  pilar: "financeiro" | "gestao" | "pessoas" | "receita" | "operacao";
}

export const ONBOARDING_SECTIONS: OnboardingSection[] = [
  { id: "financeiro", label: "Financeiro", short: "Financeiro", pilar: "financeiro" },
  { id: "gestao",     label: "Gestão",     short: "Gestão",     pilar: "gestao" },
  { id: "pessoas",    label: "Pessoas",    short: "Pessoas",    pilar: "pessoas" },
  { id: "receita",    label: "Receita",    short: "Receita",    pilar: "receita" },
  { id: "operacao",   label: "Operação",   short: "Operação",   pilar: "operacao" },
];

export type OnboardingDocumentSlotId =
  // Financeiro
  | "fluxo_de_caixa"
  | "balanco"
  | "dre"
  | "contas_pagar_receber"
  | "relatorio_inadimplencia"
  | "folha_pagamento"
  // Gestão
  | "dashboards_indicadores"
  | "relatorios_area"
  | "atas_pautas_reunioes"
  | "planos_acao"
  | "planejamento_semanal_area"
  | "quadro_tarefas_gestao"
  | "historico_pendencias_prazos"
  | "prints_execucao_recente"
  // Pessoas
  | "contratos_pj_clt"
  | "organograma_empresa"
  | "lista_equipe_cargos_salarios"
  | "metas_colaborador_entregas"
  | "indicadores_rh"
  | "avaliacoes_performance"
  | "material_onboarding"
  | "historico_desligamentos"
  | "modelo_ata_feedbacks"
  // Receita
  | "crm_leads_30d"
  | "funil_vendas_atual"
  | "taxa_conversao"
  | "canais_investimento_marketing"
  | "icp_persona"
  | "relatorios_retencao_valor_cliente"
  // Operação
  | "fluxos_processos_operacionais"
  | "pops_fluxogramas_internos"
  | "checklists_execucao"
  | "registros_atividades"
  | "prazos_entrega"
  | "registros_retrabalho_reclamacoes"
  | "indicadores_qualidade"
  | "metas_area_individuais"
  | "indicadores_area";

export interface OnboardingDocumentSlot {
  id: OnboardingDocumentSlotId;
  section: OnboardingSectionId;
  pilar: "financeiro" | "gestao" | "pessoas" | "receita" | "operacao";
  label: string;
  description: string;
  examples: string;
}

export const ONBOARDING_DOCUMENT_SLOTS: OnboardingDocumentSlot[] = [
  // ───── Financeiro ─────
  {
    id: "fluxo_de_caixa",
    section: "financeiro",
    pilar: "financeiro",
    label: "Fluxo de caixa dos últimos 3 meses",
    description:
      "Entradas e saídas dos últimos 3 meses. Permite ver descasamento de prazos, sazonalidade e necessidade de capital de giro.",
    examples: "Planilha de fluxo de caixa ou export do sistema financeiro.",
  },
  {
    id: "balanco",
    section: "financeiro",
    pilar: "financeiro",
    label: "Balanço",
    description:
      "Balanço patrimonial mais recente. Mostra ativo, passivo, endividamento e patrimônio líquido.",
    examples: "PDF do balanço, demonstração contábil.",
  },
  {
    id: "dre",
    section: "financeiro",
    pilar: "financeiro",
    label: "DRE dos últimos 3 meses",
    description:
      "Demonstração de Resultados dos últimos 3 meses. Permite ler margens, custos fixos e dependência de despesas.",
    examples: "PDF ou planilha com receita, custos, despesas, lucro.",
  },
  {
    id: "contas_pagar_receber",
    section: "financeiro",
    pilar: "financeiro",
    label: "Contas a pagar e a receber",
    description:
      "Posição atual de contas a pagar e a receber, com prazos e valores. Permite ler risco de fluxo nos próximos 30–90 dias.",
    examples: "Planilha ou relatório do sistema financeiro.",
  },
  {
    id: "relatorio_inadimplencia",
    section: "financeiro",
    pilar: "financeiro",
    label: "Relatório de inadimplência",
    description:
      "Relação de clientes inadimplentes, valores em atraso e idade da dívida. Mostra exposição a perda de receita.",
    examples: "Planilha, relatório do ERP ou export do sistema de cobrança.",
  },
  {
    id: "folha_pagamento",
    section: "financeiro",
    pilar: "financeiro",
    label: "Folha de pagamento",
    description:
      "Folha de pagamento recente da equipe (resumo da folha ou holerites). Permite ler o custo real de pessoal, encargos e distribuição salarial.",
    examples: "PDF ou planilha da folha, relatório do sistema de folha/contabilidade.",
  },

  // ───── Gestão ─────
  {
    id: "dashboards_indicadores",
    section: "gestao",
    pilar: "gestao",
    label: "Dashboards ou painéis de indicadores",
    description:
      "Painéis usados pela liderança para acompanhar a operação. Indica nível de visibilidade gerencial.",
    examples: "Print de dashboard (Power BI, Looker, Metabase), planilha ou link.",
  },
  {
    id: "relatorios_area",
    section: "gestao",
    pilar: "gestao",
    label: "Relatórios da área",
    description:
      "Relatórios periódicos produzidos pelas áreas (mensal, semanal). Mostra ritmo de prestação de contas interna.",
    examples: "PDFs, slides, documentos.",
  },
  {
    id: "atas_pautas_reunioes",
    section: "gestao",
    pilar: "gestao",
    label: "Atas e pautas de reunião",
    description:
      "Atas e pautas das principais reuniões (diretoria, lideranças, áreas). Evidencia disciplina de acompanhamento.",
    examples: "Documentos, planilhas, notas em Notion/Google Docs.",
  },
  {
    id: "planos_acao",
    section: "gestao",
    pilar: "gestao",
    label: "Planos de ação em andamento",
    description:
      "Planos de ação ativos com responsáveis, prazos e status. Permite ver capacidade real de execução.",
    examples: "Planilha 5W2H, board no Trello, planos em ferramenta de gestão.",
  },
  {
    id: "planejamento_semanal_area",
    section: "gestao",
    pilar: "gestao",
    label: "Planejamento semanal da área",
    description:
      "Planejamento semanal usado pelas áreas para priorizar atividades.",
    examples: "Planilha, board, documento.",
  },
  {
    id: "quadro_tarefas_gestao",
    section: "gestao",
    pilar: "gestao",
    label: "Quadro de tarefas ou sistema de gestão",
    description:
      "Ferramenta usada para acompanhar tarefas e rotinas (Trello, CRM, planilha, Asana, ClickUp).",
    examples: "Print, link ou export do sistema em uso.",
  },
  {
    id: "historico_pendencias_prazos",
    section: "gestao",
    pilar: "gestao",
    label: "Histórico de pendências e prazos",
    description:
      "Registro de pendências e prazos descumpridos. Mostra padrões de atraso e gargalos recorrentes.",
    examples: "Planilha, relatório, board com itens vencidos.",
  },
  {
    id: "prints_execucao_recente",
    section: "gestao",
    pilar: "gestao",
    label: "Prints de execução recente",
    description:
      "Prints recentes do sistema, CRM ou planilha que evidenciam como a operação está sendo executada hoje.",
    examples: "Imagens (PNG/JPG), PDF de prints, screenshots.",
  },

  // ───── Pessoas ─────
  {
    id: "contratos_pj_clt",
    section: "pessoas",
    pilar: "pessoas",
    label: "Contratos de trabalho PJ ou CLT",
    description:
      "Contratos vigentes da equipe (PJ e/ou CLT). Base para entender vínculos, custo e exposição trabalhista.",
    examples: "PDFs dos contratos.",
  },
  {
    id: "organograma_empresa",
    section: "pessoas",
    pilar: "pessoas",
    label: "Organograma da empresa",
    description:
      "Organograma com cargos, nomes e a quem cada pessoa se reporta. Mesmo que informal, é o ponto de partida para o Mapa de Sistemas.",
    examples: "PDF, imagem, slide ou planilha.",
  },
  {
    id: "lista_equipe_cargos_salarios",
    section: "pessoas",
    pilar: "pessoas",
    label: "Lista da equipe com funções e salários",
    description:
      "Descrição de cargos com função, nível de senioridade e remuneração. Permite cruzar custo de equipe com entrega.",
    examples: "Planilha, documento de descrição de cargos.",
  },
  {
    id: "metas_colaborador_entregas",
    section: "pessoas",
    pilar: "pessoas",
    label: "Metas por colaborador e planilhas de entregas",
    description:
      "Metas individuais e planilhas de entregas/atividades por pessoa. Mostra clareza de expectativas.",
    examples: "Planilhas, OKRs, sistema de PDI.",
  },
  {
    id: "indicadores_rh",
    section: "pessoas",
    pilar: "pessoas",
    label: "Indicadores de RH",
    description:
      "Turnover, absenteísmo e controle de atestados. Indica saúde do clima e estabilidade da equipe.",
    examples: "Planilha, dashboard, relatório do RH.",
  },
  {
    id: "avaliacoes_performance",
    section: "pessoas",
    pilar: "pessoas",
    label: "Avaliações de performance",
    description:
      "Avaliações de experiência, desempenho e PDI. Evidencia maturidade do processo de desenvolvimento de pessoas.",
    examples: "Formulários, planilhas, PDFs, sistema de RH.",
  },
  {
    id: "material_onboarding",
    section: "pessoas",
    pilar: "pessoas",
    label: "Material de onboarding e integração",
    description:
      "Material usado na integração de novos colaboradores.",
    examples: "Slides, PDF, vídeo, manual de integração.",
  },
  {
    id: "historico_desligamentos",
    section: "pessoas",
    pilar: "pessoas",
    label: "Histórico de desligamentos + entrevista de desligamento",
    description:
      "Histórico de desligamentos e modelo de entrevista de desligamento, se existir.",
    examples: "Planilha, formulário, documento.",
  },
  {
    id: "modelo_ata_feedbacks",
    section: "pessoas",
    pilar: "pessoas",
    label: "Modelo de ata ou registro de feedbacks",
    description:
      "Modelo usado para registrar feedbacks e 1:1s com a equipe.",
    examples: "Template em Google Docs, Notion, planilha.",
  },

  // ───── Receita ─────
  {
    id: "crm_leads_30d",
    section: "receita",
    pilar: "receita",
    label: "CRM com histórico de leads dos últimos 30 dias",
    description:
      "Acesso ou prints do CRM com leads dos últimos 30 dias. Permite ler volume, qualidade e tempo de resposta.",
    examples: "Acesso ao CRM, prints, export em planilha.",
  },
  {
    id: "funil_vendas_atual",
    section: "receita",
    pilar: "receita",
    label: "Funil de vendas atual",
    description:
      "Funil de vendas vigente: etapas, volume por etapa e responsáveis.",
    examples: "Diagrama, planilha, dashboard do CRM.",
  },
  {
    id: "taxa_conversao",
    section: "receita",
    pilar: "receita",
    label: "Taxa de conversão",
    description:
      "Taxas de conversão entre etapas do funil, se registradas. Separa problema de aquisição de problema de fechamento.",
    examples: "Planilha de KPIs, dashboard.",
  },
  {
    id: "canais_investimento_marketing",
    section: "receita",
    pilar: "receita",
    label: "Canais ativos e investimento em marketing",
    description:
      "Canais de aquisição em uso (orgânico, pago, indicação) e investimento mensal por canal.",
    examples: "Planilha, relatório de mídia, export do Meta/Google Ads.",
  },
  {
    id: "icp_persona",
    section: "receita",
    pilar: "receita",
    label: "Definição de ICP ou persona",
    description:
      "ICP / personas com perfil, dores, motivadores e jornada típica.",
    examples: "PDF, slide, canvas, documento.",
  },
  {
    id: "relatorios_retencao_valor_cliente",
    section: "receita",
    pilar: "receita",
    label: "Relatórios de retenção e valor do cliente",
    description:
      "ROI, ticket médio, LTV e churn. Indica saúde da base e eficiência da aquisição.",
    examples: "Planilha, dashboard, relatório de cohort.",
  },

  // ───── Operação ─────
  {
    id: "fluxos_processos_operacionais",
    section: "operacao",
    pilar: "operacao",
    label: "Fluxos e processos operacionais",
    description:
      "Fluxogramas ou descrições dos processos operacionais principais.",
    examples: "BPMN, Bizagi, Miro, PDF, imagem.",
  },
  {
    id: "pops_fluxogramas_internos",
    section: "operacao",
    pilar: "operacao",
    label: "POPs e fluxogramas de processos internos",
    description:
      "POPs e fluxogramas que descrevem as rotinas internas de execução — como o trabalho é feito, passo a passo.",
    examples: "PDFs, fluxogramas, documentos no Notion/Confluence.",
  },
  {
    id: "checklists_execucao",
    section: "operacao",
    pilar: "operacao",
    label: "Checklists de execução operacional",
    description:
      "Checklists usados para garantir execução padronizada das rotinas operacionais.",
    examples: "Planilhas, formulários, PDFs.",
  },
  {
    id: "registros_atividades",
    section: "operacao",
    pilar: "operacao",
    label: "Registros de atividades",
    description:
      "Agenda, quadro de tarefas ou registros de rotinas operacionais.",
    examples: "Print de agenda, board Trello/Asana, planilha de rotinas.",
  },
  {
    id: "prazos_entrega",
    section: "operacao",
    pilar: "operacao",
    label: "Prazos de entrega por tipo de serviço ou produto",
    description:
      "SLAs e prazos de entrega definidos por tipo de serviço/produto.",
    examples: "Planilha, documento, contrato com cláusulas de SLA.",
  },
  {
    id: "registros_retrabalho_reclamacoes",
    section: "operacao",
    pilar: "operacao",
    label: "Registros de retrabalho ou reclamações",
    description:
      "Histórico de retrabalho e reclamações de clientes. Insumo direto para priorização.",
    examples: "Planilha, sistema de tickets, relatórios.",
  },
  {
    id: "indicadores_qualidade",
    section: "operacao",
    pilar: "operacao",
    label: "Indicadores de qualidade",
    description:
      "Indicadores que medem qualidade da entrega (NPS, defeitos, satisfação).",
    examples: "Dashboard, planilha, relatório de NPS.",
  },
  {
    id: "metas_area_individuais",
    section: "operacao",
    pilar: "operacao",
    label: "Metas individuais ou da área",
    description:
      "Metas operacionais por pessoa ou área.",
    examples: "Planilha de metas, OKRs, dashboard.",
  },
  {
    id: "indicadores_area",
    section: "operacao",
    pilar: "operacao",
    label: "Indicadores da área",
    description:
      "KPIs operacionais acompanhados pela área (produtividade, SLA, eficiência).",
    examples: "Dashboard, planilha, relatório.",
  },
];

// Não há mais documento "obrigatório": para concluir a Imersão o cliente
// resolve CADA slot — envia o arquivo OU marca "não possui". Este é o conjunto
// completo de slots que precisam ser resolvidos.
export const ALL_SLOT_IDS: OnboardingDocumentSlotId[] =
  ONBOARDING_DOCUMENT_SLOTS.map((s) => s.id);

export const ACTIVE_SLOTS = ONBOARDING_DOCUMENT_SLOTS;

/**
 * slot id → rótulo humano. Derivado do array (mesmo padrão de `SLOT_PILAR` em
 * src/lib/core-consultant-attention.ts) para não virar uma segunda lista a
 * manter em sync. Usado no "mover para outra categoria" do consultor.
 */
export const SLOT_LABEL: Record<OnboardingDocumentSlotId, string> =
  Object.fromEntries(
    ONBOARDING_DOCUMENT_SLOTS.map((s) => [s.id, s.label]),
  ) as Record<OnboardingDocumentSlotId, string>;
