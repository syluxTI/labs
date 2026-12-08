// "Esqueci minha senha" pedido pelo PWA do Match (/m). O e-mail de recuperação
// usa o mesmo link de sempre (/reset-password — já liberado no Auth de
// produção); esta marca local faz a tela de redefinição, ao terminar, voltar
// para o login do app em vez do /login do site. Vale 24h e só no navegador em
// que o pedido foi feito.
//
// A marca pode levar o destino depois do login (`voltar`, ex.: "/instalar"
// quando a pessoa veio pelo QR code de instalação): o login do app recebe
// `/m/entrar?voltar=/instalar` e segue para lá.
const KEY = "brl.matchPwa.passwordReturn";
const TTL_MS = 24 * 60 * 60 * 1000;
export const MATCH_PWA_LOGIN_PATH = "/m/entrar";

/** Caminho interno do app ("/instalar"); qualquer outra coisa é descartada. */
function destinoValido(v: unknown): string | null {
  return typeof v === "string" && /^\/(?!\/)[\w\-/.?=&%]*$/.test(v) && v.length <= 300 ? v : null;
}

export function markMatchPwaPasswordReturn(voltar?: string | null): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ em: Date.now(), voltar: destinoValido(voltar) }));
  } catch {
    // armazenamento indisponível: cai no /login normal
  }
}

/** Devolve o destino do PWA (e limpa a marca) se a recuperação veio dele. */
export function consumeMatchPwaPasswordReturn(): string | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    window.localStorage.removeItem(KEY);
    if (!raw) return null;
    // Formato antigo: só o horário, em texto.
    const marca: { em?: unknown; voltar?: unknown } = /^\d+$/.test(raw) ? { em: Number(raw) } : JSON.parse(raw);
    if (typeof marca.em !== "number" || Date.now() - marca.em >= TTL_MS) return null;
    const voltar = destinoValido(marca.voltar);
    return voltar ? `${MATCH_PWA_LOGIN_PATH}?voltar=${encodeURIComponent(voltar)}` : MATCH_PWA_LOGIN_PATH;
  } catch {
    return null;
  }
}
