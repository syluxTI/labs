export type BlocoDoScorecard = "Entrega" | "Qualidade" | "Relacionamento" | "Processo";

export type ChaveDoScorecard =
  | "fechadas"
  | "sla"
  | "prospectadas"
  | "shortlist"
  | "rodadas"
  | "garantia"
  | "gestor"
  | "satisfacao"
  | "feedback_nps"
  | "processo";

export interface EntradaDoScorecard {
  fechadas: number | null;
  sla: number | null;
  prospectadas: number | null;
  shortlist: number | null;
  rodadas: number | null;
  garantia: number | null;
  gestor: number | null;
  satisfacao: number | null;
  feedback: number | null;
  nps: number | null;
  processo: number | null;
}

export interface ItemDoScorecard {
  chave: ChaveDoScorecard;
  bloco: BlocoDoScorecard;
  nome: string;
  rotuloCurto: string;
  regua: string;
  peso: number;
  pontuar: (entrada: EntradaDoScorecard) => number | null;
}

export const META_VAGAS_FECHADAS = 4;
export const META_VAGAS_PROSPECTADAS = 4;

function limitar(n: number, minimo = 0, maximo = 100): number {
  return Math.max(minimo, Math.min(maximo, n));
}

export const ITENS_DO_SCORECARD: ItemDoScorecard[] = [
  {
    chave: "fechadas",
    bloco: "Entrega",
    nome: "Vagas fechadas no mês contra a meta de 4, em pontos ponderados por complexidade",
    rotuloCurto: "Vagas fechadas",
    regua: "Pontos dividido pela meta, vezes 100, limitado a 100",
    peso: 15,
    pontuar: (e) =>
      e.fechadas === null ? null : limitar((e.fechadas / META_VAGAS_FECHADAS) * 100),
  },
  {
    chave: "sla",
    bloco: "Entrega",
    nome: "SLA de finalistas cumprido (líquido, sem a espera do cliente)",
    rotuloCurto: "SLA de finalistas",
    regua: "90% ou mais = 100; 75 a 89 = 70; 60 a 74 = 40; abaixo de 60 = 0",
    peso: 15,
    pontuar: (e) =>
      e.sla === null ? null : e.sla >= 90 ? 100 : e.sla >= 75 ? 70 : e.sla >= 60 ? 40 : 0,
  },
  {
    chave: "prospectadas",
    bloco: "Entrega",
    nome: "Vagas prospectadas no mês contra a meta de 4",
    rotuloCurto: "Vagas prospectadas",
    regua: "Prospectadas dividido pela meta, vezes 100, limitado a 100",
    peso: 5,
    pontuar: (e) =>
      e.prospectadas === null
        ? null
        : limitar((e.prospectadas / META_VAGAS_PROSPECTADAS) * 100),
  },
  {
    chave: "shortlist",
    bloco: "Qualidade",
    nome: "Aprovação da shortlist pelo cliente",
    rotuloCurto: "Aprovação da shortlist",
    regua: "70% ou mais = 100; 50 a 69 = 60; abaixo de 50 = 20",
    peso: 10,
    pontuar: (e) =>
      e.shortlist === null ? null : e.shortlist >= 70 ? 100 : e.shortlist >= 50 ? 60 : 20,
  },
  {
    chave: "rodadas",
    bloco: "Qualidade",
    nome: "Rodadas por vaga fechada",
    rotuloCurto: "Rodadas por vaga",
    regua: "1 rodada = 100; até 2 = 60; acima de 2 = 20",
    peso: 5,
    pontuar: (e) =>
      e.rodadas === null ? null : e.rodadas <= 1 ? 100 : e.rodadas <= 2 ? 60 : 20,
  },
  {
    chave: "garantia",
    bloco: "Qualidade",
    nome: "Garantia acionada (12 meses móveis)",
    rotuloCurto: "Garantia acionada",
    regua: "0% = 100; até 10% = 70; até 20% = 30; acima = 0",
    peso: 10,
    pontuar: (e) =>
      e.garantia === null
        ? null
        : e.garantia === 0
          ? 100
          : e.garantia <= 10
            ? 70
            : e.garantia <= 20
              ? 30
              : 0,
  },
  {
    chave: "gestor",
    bloco: "Qualidade",
    nome: "Avaliação do gestor aos 90 dias (média dos 3 pilares)",
    rotuloCurto: "Avaliação do gestor",
    regua: "Nota dividido por 5, vezes 100",
    peso: 10,
    pontuar: (e) => (e.gestor === null ? null : limitar((e.gestor / 5) * 100)),
  },
  {
    chave: "satisfacao",
    bloco: "Relacionamento",
    nome: "Satisfação do cliente com a vaga (0 a 10)",
    rotuloCurto: "Satisfação do cliente",
    regua: "Nota vezes 10",
    peso: 10,
    pontuar: (e) => (e.satisfacao === null ? null : limitar(e.satisfacao * 10)),
  },
  {
    chave: "feedback_nps",
    bloco: "Relacionamento",
    nome: "Feedback dado a 100% dos avaliados e NPS do candidato",
    rotuloCurto: "Feedback e NPS",
    regua: "Feedback 100% = 50 pontos; NPS 50 ou mais = 50 pontos",
    peso: 10,
    pontuar: (e) => {
      if (e.feedback === null && e.nps === null) return null;
      const porFeedback = e.feedback === null ? 0 : limitar((e.feedback / 100) * 50, 0, 50);
      const porNps = e.nps === null ? 0 : limitar(e.nps, 0, 50);
      return porFeedback + porNps;
    },
  },
  {
    chave: "processo",
    bloco: "Processo",
    nome: "Pareceres completos, check-ins feitos e dados completos",
    rotuloCurto: "Processo e registro",
    regua: "Média dos três percentuais",
    peso: 10,
    pontuar: (e) => (e.processo === null ? null : limitar(e.processo)),
  },
];

export type FaixaDoScorecard = "referencia" | "esperado" | "atencao" | "critico";

export const FAIXAS: Record<
  FaixaDoScorecard,
  { rotulo: string; tom: "good" | "neutral" | "warn" | "bad"; minimo: number }
> = {
  referencia: { rotulo: "Referência", tom: "good", minimo: 85 },
  esperado: { rotulo: "Esperado", tom: "neutral", minimo: 70 },
  atencao: { rotulo: "Atenção", tom: "warn", minimo: 55 },
  critico: { rotulo: "Crítico", tom: "bad", minimo: 0 },
};

export function faixaDaNota(nota: number): FaixaDoScorecard {
  if (nota >= FAIXAS.referencia.minimo) return "referencia";
  if (nota >= FAIXAS.esperado.minimo) return "esperado";
  if (nota >= FAIXAS.atencao.minimo) return "atencao";
  return "critico";
}

export interface PontoDoScorecard {
  chave: ChaveDoScorecard;
  rotuloCurto: string;
  pontos: number | null;
  peso: number;
}

export interface ResultadoDoScorecard {
  notaFinal: number | null;
  pesoAplicavel: number;
  faixa: FaixaDoScorecard | null;
  pontos: PontoDoScorecard[];
}

export function calcularScorecard(entrada: EntradaDoScorecard): ResultadoDoScorecard {
  let soma = 0;
  let pesoAplicavel = 0;
  const pontos: PontoDoScorecard[] = [];

  for (const item of ITENS_DO_SCORECARD) {
    const valor = item.pontuar(entrada);
    pontos.push({
      chave: item.chave,
      rotuloCurto: item.rotuloCurto,
      pontos: valor,
      peso: item.peso,
    });
    if (valor !== null) {
      soma += valor * item.peso;
      pesoAplicavel += item.peso;
    }
  }

  const notaFinal = pesoAplicavel > 0 ? soma / pesoAplicavel : null;

  return {
    notaFinal,
    pesoAplicavel,
    faixa: notaFinal === null ? null : faixaDaNota(notaFinal),
    pontos,
  };
}

export const ENTRADA_VAZIA: EntradaDoScorecard = {
  fechadas: null,
  sla: null,
  prospectadas: null,
  shortlist: null,
  rodadas: null,
  garantia: null,
  gestor: null,
  satisfacao: null,
  feedback: null,
  nps: null,
  processo: null,
};

export const NORMALIZACAO_POR_COMPLEXIDADE = [
  {
    titulo: "Pontos de entrega",
    texto:
      "Vaga simples vale 1,0; complexa 1,5; estratégica 2,0. A meta de 4 vagas vira 4 pontos no scorecard; a comissão continua contando vagas.",
  },
  {
    titulo: "Prazo",
    texto:
      "Cada vaga é medida contra o próprio prazo acordado (15 ou 30 dias), nunca contra uma média geral.",
  },
  {
    titulo: "Espera do cliente",
    texto:
      "Dias aguardando devolutiva ou pagamento são descontados do prazo (SLA líquido), como o contrato prevê.",
  },
  {
    titulo: "Mix da carteira",
    texto:
      "A coordenação distribui as vagas para que ninguém fique só com estratégicas ou só com simples; o scorecard mostra o mix ao lado da nota.",
  },
  {
    titulo: "Janela",
    texto:
      "A nota do mês é informativa; a que conta é a média móvel de 3 meses, porque qualidade e garantia chegam com atraso.",
  },
];

export const ANALISES_POR_CONSULTORA = [
  {
    analise: "Reprovação por pilar",
    pergunta:
      "Ela reprova muito em fit cultural? A régua dela está mais dura ou o briefing de cultura está fraco?",
  },
  {
    analise: "Tempo por etapa",
    pergunta: "Onde ela trava: triagem, agendamento, parecer ou follow-up com o cliente?",
  },
  {
    analise: "Família de cargo",
    pergunta: "Em que tipo de vaga ela fecha mais rápido e com mais aprovação do cliente?",
  },
  {
    analise: "Fontes que usa",
    pergunta: "Depende de portal ou trabalha banco próprio e hunting?",
  },
  {
    analise: "Acurácia do parecer",
    pergunta: "A nota que ela dá prevê a avaliação do gestor aos 90 dias?",
  },
  {
    analise: "Carteira ativa",
    pergunta: "Está acima de 10 pontos? Então o atraso é de capacidade, não de desempenho.",
  },
];

export const RITUAIS_DE_FEEDBACK = [
  {
    quando: "Semanal, 30 minutos por consultora",
    texto:
      "Carteira, dias em aberto contra prazo, próximos envios, clientes sem resposta, bloqueios.",
  },
  {
    quando: "Mensal, no fechamento",
    texto:
      "Scorecard de todas, receita por consultora e calibração: a coordenação relê 2 pareceres de cada uma e compara com a devolutiva do cliente.",
  },
  {
    quando: "Trimestral",
    texto:
      "Média móvel de 3 meses, faixas, plano de desenvolvimento, revisão das metas e das réguas (o plano de comissionamento prevê revisão após 90 dias).",
  },
];
