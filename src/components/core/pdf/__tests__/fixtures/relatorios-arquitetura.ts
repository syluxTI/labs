import type {
  MapaDecisaoReport,
  OKRReport,
  Plano16SemanasReport,
  RelatorioEvolucaoReport,
  ReportCapa,
} from "@/types/core/ai-reports";

const capa: ReportCapa = {
  empresa: "Empresa Exemplo",
  data: "28/09/2026",
  consultor: "Consultor Exemplo",
  subtitulo: "Ciclo 1",
};

export const okrExemplo: OKRReport = {
  capa,
  pilar: "pessoas",
  contexto: "Contexto do OKR.",
  objetivo: { declaracao: "Formalizar os vínculos do time.", por_que_importa: "Reduz risco." },
  key_results: [
    {
      numero: 1,
      declaracao: "2 de 2 contratos PJ assinados.",
      baseline: "0",
      alvo: "2",
      prazo: "25/10/2026",
      como_medir: "Contratos arquivados.",
      risco_principal: "Atraso do jurídico.",
      kpi: null,
    },
  ],
  dependencias: ["Jurídico disponível."],
  sugestoes_checkpoint: ["Revisar na semana 6."],
};

export const planoExemplo: Plano16SemanasReport = {
  capa,
  pilar: "pessoas",
  visao_geral: "Visão geral do plano.",
  fases: [
    {
      nome: "Estruturação base",
      semanas_range: "1-4",
      foco: "Fundamentos.",
      semanas: [
        { numero: 1, acoes: [{ texto: "Levantar contratos.", dono: "RH", entregavel: "Lista" }] },
      ],
      criterio_avanco: "Contratos levantados.",
    },
  ],
  riscos_principais: [{ fase: "Estruturação base", risco: "Atraso.", mitigacao: "Prazo curto." }],
  dicas_de_execucao: ["Começar pelo mais simples."],
};

export const mapaDecisaoExemplo: MapaDecisaoReport = {
  capa,
  contexto: "Por que decidir agora.",
  hipoteses_priorizadas: [
    {
      ranking: 1,
      pilar: "pessoas",
      titulo: "Formalização",
      impact_score: 4,
      viability_score: 3,
      real_priority: 12,
      comentario_consultor: "Prioridade clara.",
    },
  ],
  decisao: {
    pilar_principal: "pessoas",
    pilar_secundario: null,
    justificativa: "Justificativa.",
    riscos: ["Risco 1."],
    proximos_30_dias: ["Ação 1."],
  },
  ownership: [{ pilar: "pessoas", responsavel_nome: "Fulana", cargo: "RH" }],
  compromissos_das_partes: { core: ["Acompanhar."], cliente: ["Executar."] },
};

export const relatorioEvolucaoExemplo: RelatorioEvolucaoReport = {
  capa,
  mes_referencia: "Outubro/2026",
  periodo: { inicio: "2026-10-01", fim: "2026-10-31" },
  resumo_executivo: "Resumo do mês.",
  progresso_por_pilar: [
    {
      pilar: "pessoas",
      resumo: "Contratos em andamento.",
      kpis: [
        { nome: "Contratos assinados", baseline: "0", valor_atual: "1", alvo: "2", tendencia: "positiva" },
      ],
      acoes_concluidas: 3,
      acoes_pendentes: 2,
      acoes_atrasadas: 0,
    },
  ],
  pontos_de_atencao: ["Atraso do jurídico."],
  decisoes_do_periodo: ["Priorizar contratos PJ."],
  agenda_proximas_semanas: ["Revisar minutas."],
};
