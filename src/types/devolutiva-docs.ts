// Types for synthesized complementary documents (Relatório Executivo + Cronograma)

export interface RelatorioExecutivoData {
  empresa: string;
  subtitulo: string;
  paragrafos: string[];
  fechamento_paragrafos: string[];
  frase_final: string;
}

export interface FaseCronogramaDetalhada {
  fase: number;
  nome: string;
  periodo: string;
  objetivo: string;
  execucoes: string[];
  resultado_esperado: string;
}

export interface CronogramaImplementacaoData {
  empresa: string;
  fases: FaseCronogramaDetalhada[];
  visao_final: {
    resumo_fases: string[];
    citacao: string;
  };
}

export interface DocumentosSintetizados {
  relatorio_executivo: RelatorioExecutivoData;
  cronograma_implementacao: CronogramaImplementacaoData;
}
