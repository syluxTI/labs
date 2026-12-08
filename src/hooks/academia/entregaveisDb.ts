import { academiaRpc } from "./academiaDb";

export function entregaveisRpc(fn: string, args?: Record<string, unknown>) {
  return academiaRpc(fn, args);
}

export const ENTREGAVEIS_KEY = "entregaveis";

export interface RpcsDoEntregavel {
  ler: string;
  salvar: string;
}

const RELACIONAIS: Record<string, RpcsDoEntregavel> = {
  "plano-estrategico": {
    ler: "ler_plano_estrategico",
    salvar: "salvar_plano_estrategico",
  },
  organograma: {
    ler: "ler_organograma",
    salvar: "salvar_organograma",
  },
};

export function rpcsDoEntregavel(entregavelId: string): RpcsDoEntregavel | null {
  return RELACIONAIS[entregavelId] ?? null;
}

export function ehRelacional(entregavelId: string): boolean {
  return entregavelId in RELACIONAIS;
}
