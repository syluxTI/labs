// ============================================
// METODOLOGIA VANGUARD - ENGINE DE MATURIDADE
// ============================================

// Tipos de estágio de maturidade
export type EstagioMaturidade = 
  | "sobrevivencia" // 1.0 - 2.0
  | "intuicao"      // 2.1 - 3.0
  | "estruturacao"  // 3.1 - 4.0
  | "escala";       // 4.1 - 5.0

export interface MaturidadePilar {
  pilarId: string;
  pilarNome: string;
  mediaLikert: number;          // 1.0 - 5.0
  estagio: EstagioMaturidade;
  scorePercentual: number;      // 0-100%
  temEvidencia: boolean;
  scoreAjustado: number;        // Score após validação por evidência
  estagioAjustado: EstagioMaturidade;
}

export interface IndicePrioridade {
  pilarId: string;
  pilarNome: string;
  score: number;
  impactoNegocio: 1 | 2 | 3;    // Baixo, Médio, Alto
  indicePrioridade: number;     // (5 - score) * impacto
  isGargaloPrincipal: boolean;
}

export interface AnaliseVanguard {
  maturidades: MaturidadePilar[];
  paretoImpacto: IndicePrioridade[];
  gargaloPrincipal: IndicePrioridade;
  scoreGeralBruto: number;
  scoreGeralAjustado: number;
  estagioGeral: EstagioMaturidade;
}

// Peso de impacto por pilar (baseado na metodologia - 5 pilares)
export const IMPACTO_PILARES: Record<string, 1 | 2 | 3> = {
  pessoas: 2,       // Médio - importante mas não destrava rápido
  financeiro: 3,    // Alto - impacto direto no resultado
  vendas: 3,        // Alto - receita
  processos: 2,     // Médio - eficiência
  marketing: 2,     // Médio - aquisição
};

// Converter média Likert (1-5) para estágio
export function getEstagioFromLikert(media: number): EstagioMaturidade {
  if (media <= 2.0) return "sobrevivencia";
  if (media <= 3.0) return "intuicao";
  if (media <= 4.0) return "estruturacao";
  return "escala";
}

// Converter média Likert para percentual
export function likertToPercentual(media: number): number {
  return Math.round(((media - 1) / 4) * 100);
}

// Converter percentual para Likert
export function percentualToLikert(percentual: number): number {
  return 1 + (percentual / 100) * 4;
}

// REGRA CRÍTICA: Nota alta sem evidência = rebaixamento
export function aplicarValidacaoPorEvidencia(
  mediaOriginal: number, 
  temEvidencia: boolean
): number {
  // Se nota >= 4 e não tem evidência, rebaixa para 3
  if (mediaOriginal >= 4 && !temEvidencia) {
    return 3;
  }
  return mediaOriginal;
}

// Calcular índice de prioridade (Pareto)
export function calcularIndicePrioridade(
  score: number, // 1-5
  impacto: 1 | 2 | 3
): number {
  return (5 - score) * impacto;
}

// Labels para estágios
export const ESTAGIO_LABELS: Record<EstagioMaturidade, string> = {
  sobrevivencia: "Sobrevivência / Caos",
  intuicao: "Intuição / Informal",
  estruturacao: "Estruturação",
  escala: "Escala e Sustentação",
};

export const ESTAGIO_CORES: Record<EstagioMaturidade, string> = {
  sobrevivencia: "text-red-500",
  intuicao: "text-amber-500",
  estruturacao: "text-blue-500",
  escala: "text-emerald-500",
};

export const ESTAGIO_BG: Record<EstagioMaturidade, string> = {
  sobrevivencia: "from-red-500 to-rose-600",
  intuicao: "from-amber-500 to-orange-600",
  estruturacao: "from-blue-500 to-cyan-600",
  escala: "from-emerald-500 to-teal-600",
};

// Análise completa baseada nos dados do diagnóstico
export function analisarMaturidade(
  dadosDiagnostico: Array<{
    pilarId: string;
    pilarNome: string;
    respostasLikert: number[]; // Array de respostas 1-5
    materiaisEnviados: number;
    materiaisObrigatorios: number;
  }>
): AnaliseVanguard {
  // Calcular maturidade por pilar
  const maturidades: MaturidadePilar[] = dadosDiagnostico.map(pilar => {
    // Média simples das respostas Likert
    const mediaLikert = pilar.respostasLikert.length > 0
      ? pilar.respostasLikert.reduce((a, b) => a + b, 0) / pilar.respostasLikert.length
      : 1;
    
    // Evidência = todos materiais obrigatórios enviados
    const temEvidencia = pilar.materiaisEnviados >= pilar.materiaisObrigatorios;
    
    // Aplicar regra de validação
    const mediaAjustada = aplicarValidacaoPorEvidencia(mediaLikert, temEvidencia);
    
    return {
      pilarId: pilar.pilarId,
      pilarNome: pilar.pilarNome,
      mediaLikert: Math.round(mediaLikert * 10) / 10,
      estagio: getEstagioFromLikert(mediaLikert),
      scorePercentual: likertToPercentual(mediaLikert),
      temEvidencia,
      scoreAjustado: likertToPercentual(mediaAjustada),
      estagioAjustado: getEstagioFromLikert(mediaAjustada),
    };
  });

  // Calcular Pareto de Impacto
  const paretoImpacto: IndicePrioridade[] = maturidades.map(mat => {
    const impacto = IMPACTO_PILARES[mat.pilarId] || 2;
    const mediaLikertAjustada = percentualToLikert(mat.scoreAjustado);
    
    return {
      pilarId: mat.pilarId,
      pilarNome: mat.pilarNome,
      score: mat.scoreAjustado,
      impactoNegocio: impacto,
      indicePrioridade: calcularIndicePrioridade(mediaLikertAjustada, impacto),
      isGargaloPrincipal: false,
    };
  }).sort((a, b) => b.indicePrioridade - a.indicePrioridade);

  // Marcar gargalo principal
  if (paretoImpacto.length > 0) {
    paretoImpacto[0].isGargaloPrincipal = true;
  }

  // Score geral
  const scoreGeralBruto = maturidades.length > 0
    ? Math.round(maturidades.reduce((a, b) => a + b.scorePercentual, 0) / maturidades.length)
    : 0;
  
  const scoreGeralAjustado = maturidades.length > 0
    ? Math.round(maturidades.reduce((a, b) => a + b.scoreAjustado, 0) / maturidades.length)
    : 0;

  return {
    maturidades,
    paretoImpacto,
    gargaloPrincipal: paretoImpacto[0],
    scoreGeralBruto,
    scoreGeralAjustado,
    estagioGeral: getEstagioFromLikert(percentualToLikert(scoreGeralAjustado)),
  };
}

// ============================================
// CASO REAL: EMPRESA TECH DISTRIBUIDORA LTDA
// ============================================
// Empresa de distribuição de equipamentos de TI
// 45 funcionários, faturamento R$ 2.5M/ano
// Problemas: processos manuais, vendas inconsistentes

export const CASO_REAL_EMPRESA = {
  nome: "Tech Distribuidora Ltda",
  setor: "Distribuição de Equipamentos de TI",
  funcionarios: 45,
  faturamentoAnual: 2500000,
  tempoMercado: "8 anos",
  dono: "João Silva",
  
  // Respostas Likert por pilar (simulando respostas reais - 5 pilares)
  diagnostico: {
    pessoas: {
      respostas: [2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 2],
      materiaisEnviados: 0,
      materiaisObrigatorios: 0,
    },
    financeiro: {
      respostas: [4, 4, 3, 4, 5, 4, 3, 4, 4, 5, 4, 3, 4, 4, 3, 4, 5, 4, 4, 3, 4, 4],
      materiaisEnviados: 7,
      materiaisObrigatorios: 7,
    },
    vendas: {
      respostas: [3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 2, 3, 2, 3, 2, 2, 3, 2, 3],
      materiaisEnviados: 0,
      materiaisObrigatorios: 0,
    },
    processos: {
      respostas: [2, 1, 2, 2, 1, 2, 2, 1, 2, 1, 2, 2, 1, 2, 2, 1, 2, 2, 1, 2],
      materiaisEnviados: 0,
      materiaisObrigatorios: 0,
    },
    marketing: {
      respostas: [3, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2],
      materiaisEnviados: 0,
      materiaisObrigatorios: 0,
    },
  },
};

// Gerar análise do caso real (5 pilares)
export function gerarAnaliseCasoReal(): AnaliseVanguard {
  const dadosDiagnostico = [
    {
      pilarId: "pessoas",
      pilarNome: "Gestão de Pessoas",
      respostasLikert: CASO_REAL_EMPRESA.diagnostico.pessoas.respostas,
      materiaisEnviados: CASO_REAL_EMPRESA.diagnostico.pessoas.materiaisEnviados,
      materiaisObrigatorios: CASO_REAL_EMPRESA.diagnostico.pessoas.materiaisObrigatorios,
    },
    {
      pilarId: "financeiro",
      pilarNome: "Financeiro",
      respostasLikert: CASO_REAL_EMPRESA.diagnostico.financeiro.respostas,
      materiaisEnviados: CASO_REAL_EMPRESA.diagnostico.financeiro.materiaisEnviados,
      materiaisObrigatorios: CASO_REAL_EMPRESA.diagnostico.financeiro.materiaisObrigatorios,
    },
    {
      pilarId: "vendas",
      pilarNome: "Vendas/Comercial",
      respostasLikert: CASO_REAL_EMPRESA.diagnostico.vendas.respostas,
      materiaisEnviados: CASO_REAL_EMPRESA.diagnostico.vendas.materiaisEnviados,
      materiaisObrigatorios: CASO_REAL_EMPRESA.diagnostico.vendas.materiaisObrigatorios,
    },
    {
      pilarId: "processos",
      pilarNome: "Processos",
      respostasLikert: CASO_REAL_EMPRESA.diagnostico.processos.respostas,
      materiaisEnviados: CASO_REAL_EMPRESA.diagnostico.processos.materiaisEnviados,
      materiaisObrigatorios: CASO_REAL_EMPRESA.diagnostico.processos.materiaisObrigatorios,
    },
    {
      pilarId: "marketing",
      pilarNome: "Marketing",
      respostasLikert: CASO_REAL_EMPRESA.diagnostico.marketing.respostas,
      materiaisEnviados: CASO_REAL_EMPRESA.diagnostico.marketing.materiaisEnviados,
      materiaisObrigatorios: CASO_REAL_EMPRESA.diagnostico.marketing.materiaisObrigatorios,
    },
  ];

  return analisarMaturidade(dadosDiagnostico);
}
