import type { PilarId } from "@/data/talentos/metodologia";

export const NOTA_MINIMA_POR_PILAR = 3;

export interface PesosDaFamilia {
  peso_comportamental: number;
  peso_fit_cultural: number;
  peso_tecnica: number;
}

export interface NotasDosPilares {
  comportamental: number | null;
  fit_cultural: number | null;
  tecnica: number | null;
}

export type Recomendacao =
  | "forte"
  | "recomendado"
  | "com_ressalvas"
  | "nao_apresentar"
  | "eliminado";

export type TomDeResultado = "good" | "neutral" | "warn" | "bad";

export interface ResultadoDaAvaliacao {
  completa: boolean;
  aprovado: boolean;
  pilaresReprovados: PilarId[];
  notaFinal: number | null;
  aderencia: number | null;
  recomendacao: Recomendacao | null;
  rotulo: string;
  tom: TomDeResultado;
  memoriaDeCalculo: string | null;
}

const ROTULOS: Record<Recomendacao, { rotulo: string; tom: TomDeResultado }> = {
  forte: { rotulo: "Forte recomendação", tom: "good" },
  recomendado: { rotulo: "Recomendado", tom: "neutral" },
  com_ressalvas: { rotulo: "Recomendado com ressalvas", tom: "warn" },
  nao_apresentar: { rotulo: "Não apresentar", tom: "bad" },
  eliminado: {
    rotulo: "Não apresentar: requisito eliminatório não atendido",
    tom: "bad",
  },
};

export const NOME_DO_PILAR: Record<PilarId, string> = {
  comportamental: "comportamental",
  fit_cultural: "fit cultural",
  tecnica: "técnica",
};

function notaValida(n: number | null | undefined): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 5;
}

export function calcularAvaliacao(
  notas: NotasDosPilares,
  pesos: PesosDaFamilia,
  opcoes: { eliminatorioReprovado?: boolean } = {},
): ResultadoDaAvaliacao {
  const { comportamental, fit_cultural, tecnica } = notas;
  const eliminado = opcoes.eliminatorioReprovado === true;

  if (!notaValida(comportamental) || !notaValida(fit_cultural) || !notaValida(tecnica)) {
    return {
      completa: false,
      aprovado: false,
      pilaresReprovados: [],
      notaFinal: null,
      aderencia: null,
      recomendacao: eliminado ? "eliminado" : null,
      rotulo: eliminado ? ROTULOS.eliminado.rotulo : "Avaliação incompleta",
      tom: eliminado ? "bad" : "neutral",
      memoriaDeCalculo: null,
    };
  }

  const pilaresReprovados: PilarId[] = [];
  if (comportamental < NOTA_MINIMA_POR_PILAR) pilaresReprovados.push("comportamental");
  if (fit_cultural < NOTA_MINIMA_POR_PILAR) pilaresReprovados.push("fit_cultural");
  if (tecnica < NOTA_MINIMA_POR_PILAR) pilaresReprovados.push("tecnica");

  const somaDosPesos =
    pesos.peso_comportamental + pesos.peso_fit_cultural + pesos.peso_tecnica;
  const notaFinal =
    somaDosPesos > 0
      ? (comportamental * pesos.peso_comportamental +
          fit_cultural * pesos.peso_fit_cultural +
          tecnica * pesos.peso_tecnica) /
        somaDosPesos
      : 0;

  let recomendacao: Recomendacao;
  if (eliminado) recomendacao = "eliminado";
  else if (pilaresReprovados.length > 0) recomendacao = "nao_apresentar";
  else if (notaFinal >= 4.2) recomendacao = "forte";
  else if (notaFinal >= 3.5) recomendacao = "recomendado";
  else recomendacao = "com_ressalvas";

  return {
    completa: true,
    aprovado: !eliminado && pilaresReprovados.length === 0,
    pilaresReprovados,
    notaFinal,
    aderencia: notaFinal / 5,
    recomendacao,
    rotulo: ROTULOS[recomendacao].rotulo,
    tom: ROTULOS[recomendacao].tom,
    memoriaDeCalculo: `(${comportamental} × ${pesos.peso_comportamental} + ${fit_cultural} × ${pesos.peso_fit_cultural} + ${tecnica} × ${pesos.peso_tecnica}) ÷ ${somaDosPesos}`,
  };
}

export function listarPilaresReprovados(pilares: PilarId[]): string {
  return pilares.map((p) => NOME_DO_PILAR[p]).join(" e ");
}
