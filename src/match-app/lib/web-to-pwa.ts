import { isIOS } from "./pwa";

/**
 * Celular no Match web (/match) → app (/m).
 *
 * As telas são as mesmas, mas no celular o /m é a experiência certa: instalável,
 * com push, swipe no Descobrir. Então quem abre /match num aparelho móvel é
 * levado para o endereço equivalente em /m (https://brllabs.com.br/m em
 * produção — mesma origem, a sessão do Supabase vale nos dois).
 *
 * "Aparelho móvel" é o dispositivo (user agent), não a largura da janela — um
 * navegador de computador estreito continua no web.
 */
export function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (uaData?.mobile === true) return true;
  return /android|iphone|ipad|ipod|windows phone|mobile/i.test(navigator.userAgent) || isIOS();
}

/** Rotas web (/match/...) → rotas do app (/m/...). `null` = fica no web. */
const ROUTES: Array<[RegExp, (m: RegExpMatchArray) => string | null]> = [
  // Admin só existe no web.
  [/^\/match\/admin(\/|$)/, () => null],
  [/^\/match\/?$/, () => "/descobrir"],
  [/^\/match\/(empresas|recomendacoes)\/?$/, () => "/descobrir"],
  [/^\/match\/buscar\/?$/, () => "/buscar"],
  [/^\/match\/empresa\/([^/]+)\/?$/, (m) => `/empresa/${m[1]}`],
  [/^\/match\/matches\/?$/, () => "/matches"],
  [/^\/match\/mensagens\/?$/, () => "/conversas"],
  [/^\/match\/mensagens\/([^/]+)\/?$/, (m) => `/conversas/${m[1]}`],
  [/^\/match\/eventos\/?$/, () => "/eventos"],
  [/^\/match\/indicacoes\/?$/, () => "/perfil/indicacoes"],
  // Push e instalação: no web é uma página que manda para o app.
  [/^\/match\/perfil\/app\/?$/, () => "/perfil/instalar"],
  [/^\/match\/perfil(\/.*)?$/, (m) => `/perfil${m[1] ?? ""}`],
  [/^\/match\/bem-vindo\/?$/, () => "/bem-vindo"],
];

/**
 * Endereço em /m equivalente a um caminho do Match web, ou `null` quando não há
 * (páginas de admin). `search` (query string) é preservado.
 */
export function matchWebToPwaPath(pathname: string, search = ""): string | null {
  if (!/^\/match(\/|$)/.test(pathname)) return null;
  for (const [re, build] of ROUTES) {
    const m = pathname.match(re);
    if (!m) continue;
    const target = build(m);
    return target === null ? null : `/m${target}${search}`;
  }
  // Caminho web desconhecido: a home do app.
  return `/m/descobrir${search}`;
}
