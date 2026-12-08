export interface PartesDoValor {
  prefixo: string;
  inteiro: string;
  fracao: string;
  sufixo: string;
}

const SEM_VALOR: PartesDoValor = { prefixo: "", inteiro: "–", fracao: "", sufixo: "" };

export function formatarMoeda(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "–";
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatarMoedaCompacta(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "–";
  if (Math.abs(valor) >= 1_000_000) {
    return `R$ ${(valor / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  }
  if (Math.abs(valor) >= 1_000) {
    return `R$ ${(valor / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  }
  return `R$ ${valor.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

export function formatarNumero(
  valor: number | null | undefined,
  casas = 0,
): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "–";
  return valor.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
}

export function formatarPercentual(
  valor: number | null | undefined,
  casas = 0,
): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "–";
  return `${formatarNumero(valor, casas)}%`;
}

export function formatarDias(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "–";
  return `${formatarNumero(valor, Number.isInteger(valor) ? 0 : 1)} ${valor === 1 ? "dia" : "dias"}`;
}

export function formatarNota(valor: number | null | undefined, casas = 2): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "–";
  return formatarNumero(valor, casas);
}

export function formatarData(iso: string | null | undefined): string {
  if (!iso) return "–";
  const partes = iso.slice(0, 10).split("-");
  if (partes.length !== 3) return iso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export function formatarMes(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "");
}

function dividir(texto: string, separador: string): { inteiro: string; fracao: string } {
  const indice = texto.lastIndexOf(separador);
  if (indice === -1) return { inteiro: texto, fracao: "" };
  return { inteiro: texto.slice(0, indice), fracao: texto.slice(indice) };
}

export function partesDeContagem(valor: number | null | undefined): PartesDoValor {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_VALOR;
  return { prefixo: "", inteiro: formatarNumero(valor, 0), fracao: "", sufixo: "" };
}

export function partesDePercentual(
  valor: number | null | undefined,
  casas = 0,
): PartesDoValor {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_VALOR;
  const { inteiro, fracao } = dividir(formatarNumero(valor, casas), ",");
  return { prefixo: "", inteiro, fracao, sufixo: "%" };
}

export function partesDeMoeda(valor: number | null | undefined): PartesDoValor {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_VALOR;
  if (Math.abs(valor) >= 1_000) {
    const escala = Math.abs(valor) >= 1_000_000 ? 1_000_000 : 1_000;
    const sufixo = escala === 1_000_000 ? " mi" : " mil";
    const { inteiro, fracao } = dividir(
      (valor / escala).toLocaleString("pt-BR", { maximumFractionDigits: 1 }),
      ",",
    );
    return { prefixo: "R$ ", inteiro, fracao, sufixo };
  }
  return {
    prefixo: "R$ ",
    inteiro: formatarNumero(valor, 0),
    fracao: "",
    sufixo: "",
  };
}

export function partesDeNota(
  valor: number | null | undefined,
  casas = 1,
  sufixo = "",
): PartesDoValor {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_VALOR;
  const { inteiro, fracao } = dividir(formatarNumero(valor, casas), ",");
  return { prefixo: "", inteiro, fracao, sufixo };
}

export function partesDeDias(valor: number | null | undefined): PartesDoValor {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_VALOR;
  const { inteiro, fracao } = dividir(formatarNumero(valor, Number.isInteger(valor) ? 0 : 1), ",");
  return { prefixo: "", inteiro, fracao, sufixo: valor === 1 ? " dia" : " dias" };
}

export function iniciais(nome: string | null | undefined): string {
  const fonte = (nome ?? "").trim();
  if (!fonte) return "–";
  const partes = fonte.split(/\s+/).filter(Boolean);
  if (partes.length >= 2) {
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }
  return fonte.slice(0, 2).toUpperCase();
}

export function semAcento(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}
