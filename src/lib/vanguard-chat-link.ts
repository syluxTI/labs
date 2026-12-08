/**
 * Links dos e-mails de aviso do chat do Vanguard (edge function
 * `vanguard-chat-email-notify`):
 *
 *   • cliente → `/vanguard?chat=1`              abre o widget do chat;
 *   • equipe  → `/vanguard/inbox?empresa=<id>`  abre a conversa no Inbox.
 *
 * O Login não preserva o destino (sempre segue para a seleção de empresa), então
 * quem chega deslogado perderia o pedido no caminho. `guardarPedidoDoChat`
 * guarda na sessão da aba antes do redirect, e `consumir*` lê da URL ou da
 * sessão — e apaga, para o pedido valer uma vez só.
 */

const CHAVE_ABRIR_CHAT = "vanguard-chat-link:abrir";
const CHAVE_EMPRESA = "vanguard-chat-link:empresa";

export function guardarPedidoDoChat(search: string): void {
  const params = new URLSearchParams(search);
  try {
    if (params.get("chat") === "1") sessionStorage.setItem(CHAVE_ABRIR_CHAT, "1");
    const empresa = params.get("empresa");
    if (empresa) sessionStorage.setItem(CHAVE_EMPRESA, empresa);
  } catch {
    // Sem sessionStorage (aba privada bloqueada): o link só funciona logado.
  }
}

function consumirDaSessao(chave: string): string | null {
  try {
    const valor = sessionStorage.getItem(chave);
    if (valor !== null) sessionStorage.removeItem(chave);
    return valor;
  } catch {
    return null;
  }
}

/** Cliente: o link pediu para abrir o chat? */
export function consumirPedidoAbrirChat(search: string): boolean {
  const naSessao = consumirDaSessao(CHAVE_ABRIR_CHAT) === "1";
  return new URLSearchParams(search).get("chat") === "1" || naSessao;
}

/** Equipe: qual conversa o link pediu para abrir no Inbox? */
export function consumirPedidoEmpresa(search: string): string | null {
  const naSessao = consumirDaSessao(CHAVE_EMPRESA);
  return new URLSearchParams(search).get("empresa") || naSessao;
}
