import { MATCH_PWA_BASE } from "../config";

/**
 * Para onde o login do app (/m/entrar) leva depois de entrar.
 *
 * Normalmente vem no `state` da navegação (a porta de entrada guarda a tela
 * que a pessoa tentou abrir). Para links de fora, como o QR code da página de
 * instalação, o destino vai no endereço — `/entrar?voltar=/instalar` —, que
 * sobrevive a recarregar a página e ao "Esqueci minha senha". Sem nenhum dos
 * dois, o login leva ao Descobrir, como sempre.
 */

export const PARAM_VOLTAR = "voltar";

/** Página de instalação do app (destino do QR code). */
export const CAMINHO_INSTALAR = "/instalar";

/** Endereço público da página de instalação — o que vai no QR code. */
export function linkDaPaginaDeInstalacao(origem: string = window.location.origin): string {
  return `${origem}${MATCH_PWA_BASE}${CAMINHO_INSTALAR}`;
}

/**
 * Aceita só caminho interno do app ("/instalar", "/conversas/x?aba=y").
 * Recusa endereço de fora ("//site", "https://…"), as próprias telas de login
 * e valores estranhos — o destino vem da URL, então qualquer um pode escrevê-lo.
 */
export function destinoSeguro(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const v = valor.trim();
  if (!v.startsWith("/") || v.startsWith("//") || v.length > 300) return null;
  // Espaços, quebras de linha e caracteres de controle ficam de fora com o \s
  // e a checagem de código abaixo.
  if (/[\\\s<>"']/.test(v) || [...v].some((c) => c.charCodeAt(0) < 32)) return null;
  if (/^\/(entrar|esqueci-senha)(\/|\?|$)/.test(v)) return null;
  return v;
}

/** Destino pedido em `?voltar=` de uma query string (ou null). */
export function destinoDaQuery(search: string): string | null {
  return destinoSeguro(new URLSearchParams(search).get(PARAM_VOLTAR));
}

/** `caminho` com `?voltar=destino` (sem nada quando não há destino). */
export function comVolta(caminho: string, destino: string | null | undefined): string {
  const d = destinoSeguro(destino);
  return d ? `${caminho}?${PARAM_VOLTAR}=${encodeURIComponent(d)}` : caminho;
}
