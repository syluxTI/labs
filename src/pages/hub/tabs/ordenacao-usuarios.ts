export type OrdenacaoId =
  | "nome-asc"
  | "nome-desc"
  | "produtos-desc"
  | "produtos-asc"
  | "data-desc"
  | "data-asc";

export const ORDENACAO_PADRAO: OrdenacaoId = "data-desc";

export const ORDENACOES: { id: OrdenacaoId; label: string }[] = [
  { id: "nome-asc", label: "Nome (A → Z)" },
  { id: "nome-desc", label: "Nome (Z → A)" },
  { id: "produtos-desc", label: "Produtos (mais → menos)" },
  { id: "produtos-asc", label: "Produtos (menos → mais)" },
  { id: "data-desc", label: "Data (mais recente)" },
  { id: "data-asc", label: "Data (mais antiga)" },
];

export interface Acessores<T> {
  nome: (item: T) => string | null | undefined;
  produtos: (item: T) => string[];
  data: (item: T) => string | null | undefined;
}

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function porNome<T>(a: T, b: T, ac: Acessores<T>): number {
  return collator.compare(ac.nome(a) ?? "", ac.nome(b) ?? "");
}

function tempo(iso: string | null | undefined): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function porProdutos<T>(a: T, b: T, ac: Acessores<T>): number {
  const pa = ac.produtos(a);
  const pb = ac.produtos(b);
  if (pa.length !== pb.length) return pa.length - pb.length;
  return collator.compare([...pa].sort().join(","), [...pb].sort().join(","));
}

export function ordenarLista<T>(lista: T[], ordenacao: OrdenacaoId, ac: Acessores<T>): T[] {
  const copia = [...lista];
  switch (ordenacao) {
    case "nome-asc":
      return copia.sort((a, b) => porNome(a, b, ac));
    case "nome-desc":
      return copia.sort((a, b) => porNome(b, a, ac));
    case "produtos-desc":
      return copia.sort((a, b) => porProdutos(b, a, ac) || porNome(a, b, ac));
    case "produtos-asc":
      return copia.sort((a, b) => porProdutos(a, b, ac) || porNome(a, b, ac));
    case "data-asc":
      return copia.sort((a, b) => tempo(ac.data(a)) - tempo(ac.data(b)) || porNome(a, b, ac));
    case "data-desc":
    default:
      return copia.sort((a, b) => tempo(ac.data(b)) - tempo(ac.data(a)) || porNome(a, b, ac));
  }
}
