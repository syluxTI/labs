export const FONTE_FILHO = "brl-entregavel";
export const FONTE_PAI = "brl-academia";

export type RegistroDoEntregavel =
  | { t: "j"; v: unknown }
  | { t: "s"; v: string };

export type DadosDoEntregavel = Record<string, RegistroDoEntregavel>;

export interface SessaoDoEntregavel {
  userId: string | null;
  nome: string;
  email: string;
  empresa: string;
  ehEquipe: boolean;
  podeEscrever: boolean;
  tema: "light" | "dark";
}

export type MensagemDoFilho =
  | { fonte: typeof FONTE_FILHO; tipo: "ola" }
  | { fonte: typeof FONTE_FILHO; tipo: "pronto" }
  | { fonte: typeof FONTE_FILHO; tipo: "fechar" }
  | { fonte: typeof FONTE_FILHO; tipo: "falhou-gravacao" }
  | { fonte: typeof FONTE_FILHO; tipo: "gravar"; id: number; dados: DadosDoEntregavel }
  | { fonte: typeof FONTE_FILHO; tipo: "perfis"; id: number; ids: string[] }
  | { fonte: typeof FONTE_FILHO; tipo: "colecao"; id: number; nome: string }
  | { fonte: typeof FONTE_FILHO; tipo: "documento"; id: number; caminho: string }
  | { fonte: typeof FONTE_FILHO; tipo: "ler"; id: number }
  | { fonte: typeof FONTE_FILHO; tipo: "salvar"; id: number; estado: unknown };

const TIPOS_DO_FILHO = new Set([
  "ola",
  "pronto",
  "fechar",
  "falhou-gravacao",
  "gravar",
  "perfis",
  "colecao",
  "documento",
  "ler",
  "salvar",
]);

const PREFIXO_DOC = "doc:";

export function documentoGuardado(dados: DadosDoEntregavel): unknown {
  for (const [chave, registro] of Object.entries(dados)) {
    if (chave.startsWith(PREFIXO_DOC) && registro.t === "j") return registro.v;
  }
  return null;
}

export function ehMensagemDoFilho(dado: unknown): dado is MensagemDoFilho {
  if (!dado || typeof dado !== "object") return false;
  const bruto = dado as Record<string, unknown>;
  return bruto.fonte === FONTE_FILHO && typeof bruto.tipo === "string" && TIPOS_DO_FILHO.has(bruto.tipo);
}

export function ehDadosDoEntregavel(dado: unknown): dado is DadosDoEntregavel {
  if (!dado || typeof dado !== "object" || Array.isArray(dado)) return false;
  return Object.values(dado as Record<string, unknown>).every((registro) => {
    if (!registro || typeof registro !== "object") return false;
    const r = registro as Record<string, unknown>;
    if (r.t === "s") return typeof r.v === "string";
    return r.t === "j";
  });
}

export function montarSessao(entrada: {
  userId?: string | null;
  nome?: string | null;
  email?: string | null;
  empresa?: string | null;
  ehEquipe?: boolean;
  podeEscrever?: boolean;
  tema?: "light" | "dark";
}): SessaoDoEntregavel {
  return {
    userId: entrada.userId ?? null,
    nome: entrada.nome ?? "",
    email: entrada.email ?? "",
    empresa: entrada.empresa ?? "",
    ehEquipe: Boolean(entrada.ehEquipe),
    podeEscrever: Boolean(entrada.podeEscrever),
    tema: entrada.tema === "dark" ? "dark" : "light",
  };
}

export function mensagemDeAbertura(sessao: SessaoDoEntregavel, dados: DadosDoEntregavel) {
  return { fonte: FONTE_PAI, tipo: "abrir" as const, sessao, dados };
}

export function mensagemDeFlush() {
  return { fonte: FONTE_PAI, tipo: "guardar-agora" as const };
}

export function mensagemDeResposta(id: number, valor: unknown) {
  return { fonte: FONTE_PAI, tipo: "resposta" as const, id, ok: true, valor };
}

export function mensagemDeErro(id: number, erro: string) {
  return { fonte: FONTE_PAI, tipo: "resposta" as const, id, ok: false, erro };
}

const CHAVE_LIMITE = 1_800_000;

export function cabeNoLimite(dados: DadosDoEntregavel): boolean {
  try {
    return JSON.stringify(dados).length < CHAVE_LIMITE;
  } catch {
    return false;
  }
}
