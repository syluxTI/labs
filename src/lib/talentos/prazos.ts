export type Complexidade = "simples" | "complexa" | "estrategica";

export type StatusDaVaga =
  | "briefing"
  | "aberta"
  | "em_avaliacao"
  | "finalistas_enviados"
  | "em_proposta"
  | "fechada"
  | "cancelada"
  | "congelada";

export const ROTULO_COMPLEXIDADE: Record<Complexidade, string> = {
  simples: "Simples",
  complexa: "Complexa",
  estrategica: "Estratégica",
};

export const ROTULO_STATUS: Record<StatusDaVaga, string> = {
  briefing: "Briefing",
  aberta: "Aberta",
  em_avaliacao: "Em avaliação",
  finalistas_enviados: "Finalistas enviados",
  em_proposta: "Em proposta",
  fechada: "Fechada",
  cancelada: "Cancelada",
  congelada: "Congelada",
};

export const PRAZO_ATE_FINALISTAS: Record<Complexidade, number> = {
  simples: 15,
  complexa: 30,
  estrategica: 30,
};

export const META_TIME_TO_FILL: Record<Complexidade, number> = {
  simples: 30,
  complexa: 45,
  estrategica: 60,
};

export const META_TEMPO_BRL: Record<Complexidade, number | null> = {
  simples: 20,
  complexa: 30,
  estrategica: null,
};

export const PONTOS_POR_COMPLEXIDADE: Record<Complexidade, number> = {
  simples: 1,
  complexa: 1.5,
  estrategica: 2,
};

export const PROBABILIDADE_DO_PIPELINE: Partial<Record<StatusDaVaga, number>> = {
  briefing: 0.1,
  aberta: 0.2,
  em_avaliacao: 0.4,
  finalistas_enviados: 0.7,
  em_proposta: 0.9,
};

export const STATUS_EM_ANDAMENTO: StatusDaVaga[] = [
  "briefing",
  "aberta",
  "em_avaliacao",
  "finalistas_enviados",
  "em_proposta",
];

export const CARTEIRA_IDEAL_EM_PONTOS = { minimo: 6, maximo: 10 };

export type Semaforo = "verde" | "amarelo" | "vermelho";

export const ROTULO_SEMAFORO: Record<Semaforo, string> = {
  verde: "No prazo",
  amarelo: "Em alerta",
  vermelho: "Atrasada",
};

const MS_POR_DIA = 86_400_000;

function paraData(valor: string | Date | null | undefined): Date | null {
  if (!valor) return null;
  const d = valor instanceof Date ? valor : new Date(`${valor}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function diasEntre(
  inicio: string | Date | null | undefined,
  fim: string | Date | null | undefined,
): number | null {
  const a = paraData(inicio);
  const b = paraData(fim);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / MS_POR_DIA);
}

export function diasEmAberto(
  dataDeAbertura: string | Date | null | undefined,
  hoje: string | Date = new Date(),
): number | null {
  const dias = diasEntre(dataDeAbertura, hoje);
  return dias === null ? null : Math.max(0, dias);
}

export function prazoDeReferencia(
  complexidade: Complexidade,
  jaTevePrimeiroEnvio: boolean,
  prazoAcordado?: number | null,
): number {
  if (jaTevePrimeiroEnvio) return META_TIME_TO_FILL[complexidade];
  return prazoAcordado ?? PRAZO_ATE_FINALISTAS[complexidade];
}

export function semaforo(dias: number | null, prazo: number | null): Semaforo | null {
  if (dias === null || prazo === null || prazo <= 0) return null;
  if (dias > prazo) return "vermelho";
  if (dias >= prazo * 0.8) return "amarelo";
  return "verde";
}

export function slaCumprido(
  prazoAteFinalistas: number | null,
  prazoAcordado: number | null,
): boolean | null {
  if (prazoAteFinalistas === null || prazoAcordado === null) return null;
  return prazoAteFinalistas <= prazoAcordado;
}

export function pontosDaCarteira(
  vagas: { complexidade: Complexidade }[],
): number {
  return vagas.reduce((soma, v) => soma + PONTOS_POR_COMPLEXIDADE[v.complexidade], 0);
}

export function pipelinePonderado(
  vagas: { status: StatusDaVaga; ticket: number | null }[],
): { vagas: number; valor: number } {
  return vagas.reduce(
    (acumulado, v) => {
      const p = PROBABILIDADE_DO_PIPELINE[v.status];
      if (p === undefined) return acumulado;
      return {
        vagas: acumulado.vagas + p,
        valor: acumulado.valor + p * (v.ticket ?? 0),
      };
    },
    { vagas: 0, valor: 0 },
  );
}

export function mediana(valores: (number | null | undefined)[]): number | null {
  const limpos = valores
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (limpos.length === 0) return null;
  const meio = Math.floor(limpos.length / 2);
  return limpos.length % 2 === 0 ? (limpos[meio - 1] + limpos[meio]) / 2 : limpos[meio];
}

export function percentil(
  valores: (number | null | undefined)[],
  p: number,
): number | null {
  const limpos = valores
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (limpos.length === 0) return null;
  const posicao = (limpos.length - 1) * p;
  const baixo = Math.floor(posicao);
  const alto = Math.ceil(posicao);
  if (baixo === alto) return limpos[baixo];
  return limpos[baixo] + (limpos[alto] - limpos[baixo]) * (posicao - baixo);
}

export const MINIMO_PARA_PERCENTUAL = 10;

export function podeMostrarPercentual(base: number): boolean {
  return base >= MINIMO_PARA_PERCENTUAL;
}

export function indiceDeQualidade(entrada: {
  ficouNaGarantia: boolean | null;
  avaliacaoDoGestor: number | null;
  satisfacaoDoCliente: number | null;
}): number | null {
  const partes: number[] = [];
  if (entrada.ficouNaGarantia !== null) partes.push(entrada.ficouNaGarantia ? 100 : 0);
  if (entrada.avaliacaoDoGestor !== null)
    partes.push((entrada.avaliacaoDoGestor / 5) * 100);
  if (entrada.satisfacaoDoCliente !== null)
    partes.push((entrada.satisfacaoDoCliente / 10) * 100);
  if (partes.length === 0) return null;
  return partes.reduce((a, b) => a + b, 0) / partes.length;
}
