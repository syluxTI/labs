/**
 * Tema (claro/escuro) da visão do cliente no CORE.
 *
 * A escolha é do DONO, feita no seletor da barra lateral, e fica guardada
 * neste navegador. Sem escolha salva, vale o tema do sistema operacional.
 * Staff e líder não passam por aqui: o shell deles segue escuro.
 *
 * O `localStorage` pode não existir ou lançar (aba anônima, dados
 * bloqueados) — por isso toda leitura e escrita é protegida, e a falha só
 * significa "não lembrar".
 */

export type TemaDoCliente = "claro" | "escuro";

/**
 * Os tons semânticos do design system do cliente — cada um vira um par de
 * tokens (`--core-*` e `--core-*-soft`) que se ajusta sozinho ao tema.
 */
export type Tom = "neutro" | "marca" | "sucesso" | "alerta" | "perigo" | "info";

export const CHAVE_DO_TEMA = "core:cliente:tema";

type Leitor = Pick<Storage, "getItem">;
type Escritor = Pick<Storage, "setItem">;

function armazenamento(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** O tema salvo, se houver um válido. */
export function temaSalvo(
  storage: Leitor | null = armazenamento(),
): TemaDoCliente | null {
  try {
    const valor = storage?.getItem(CHAVE_DO_TEMA);
    return valor === "claro" || valor === "escuro" ? valor : null;
  } catch {
    return null;
  }
}

/** O tema do sistema operacional (claro quando não dá para saber). */
export function temaDoSistema(): TemaDoCliente {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "escuro"
      : "claro";
  } catch {
    return "claro";
  }
}

/** Com o que a tela abre: o salvo; sem ele, o do sistema. */
export function temaInicial(storage?: Leitor | null): TemaDoCliente {
  return temaSalvo(storage === undefined ? armazenamento() : storage) ?? temaDoSistema();
}

export function salvarTema(
  tema: TemaDoCliente,
  storage: Escritor | null = armazenamento(),
): void {
  try {
    storage?.setItem(CHAVE_DO_TEMA, tema);
  } catch {
    // Sem armazenamento a escolha vale só nesta visita.
  }
}

/**
 * Classes do shell do cliente — no wrapper do layout e espelhadas no
 * `<html>`, para os portais do Radix (diálogo, select, menu) herdarem.
 */
export function classesDoTema(tema: TemaDoCliente): string[] {
  return tema === "escuro"
    ? ["core-theme", "core-cliente", "dark"]
    : ["core-theme", "core-cliente"];
}
