/**
 * Filtro por data de cadastro do cliente, ao lado da busca da aba
 * "Excluir módulos" — tipos e regras. O componente está em FiltroDeData.tsx.
 *
 * Por que faixas e meses, e não uma lista de dias: `profiles.created_at` cobre
 * 125 dias distintos em 9 meses (medido em 2026-10-18), então um menu por dia
 * — como o da aba Usuários › Evento, que é escopado a um evento — teria mais de
 * cem itens aqui. Faixas relativas resolvem o uso comum ("quem entrou nos
 * últimos 7 dias") e a lista de meses dá o recorte preciso em ~9 itens.
 *
 * A data é a do CADASTRO do cliente, não a do conteúdo dele. Filtrar pela data
 * da última atividade exigiria buscar o conteúdo dos 1.237 clientes, e não só
 * das linhas visíveis — ver a busca em lote em modulos.ts.
 */
export type FiltroData =
  | { tipo: "qualquer" }
  | { tipo: "dias"; dias: number }
  /** Mês de cadastro no formato `YYYY-MM`. */
  | { tipo: "mes"; mes: string };

export const FILTRO_QUALQUER: FiltroData = { tipo: "qualquer" };

const FAIXAS = [7, 30, 90] as const;

const MESES_PT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

/** `YYYY-MM` da data, no fuso local (é como o resto da UI formata datas). */
export function mesDe(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** `2026-10` → `out/2026`. */
export function rotuloDeMes(mes: string): string {
  const [ano, m] = mes.split("-");
  return `${MESES_PT[Number(m) - 1] ?? m}/${ano}`;
}

export function rotuloDoFiltro(f: FiltroData): string {
  if (f.tipo === "dias") return `Últimos ${f.dias} dias`;
  if (f.tipo === "mes") return rotuloDeMes(f.mes);
  return "Qualquer data";
}

/**
 * Cliente sem `created_at` sai de qualquer recorte com data — não há como
 * afirmar que ele pertence à faixa. Em "Qualquer data" ele continua na lista.
 */
export function passaNoFiltro(f: FiltroData, iso: string | null | undefined): boolean {
  if (f.tipo === "qualquer") return true;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  if (f.tipo === "dias") return t >= Date.now() - f.dias * 24 * 60 * 60 * 1000;
  return mesDe(iso) === f.mes;
}

/** Faixas relativas oferecidas no menu, em dias. */
export const FAIXAS_EM_DIAS = [7, 30, 90] as const;
