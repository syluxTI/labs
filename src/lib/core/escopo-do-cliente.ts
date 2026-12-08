/**
 * O ESCOPO DO CLIENTE no CORE — o que o dono e os líderes do time dele
 * enxergam e o que eles alcançam.
 *
 * A visão do cliente tem duas portas, e só duas — para o DONO e para o LÍDER:
 *
 *   1. **Mapa do CORE** — a página de entrada do acompanhamento
 *      (`/core/engagements/:id`), que até 21/10/2026 se chamava "Início".
 *   2. **Plano de execução** — o quadro de tarefas (Kanban) do ciclo.
 *
 * Todas as outras páginas CONTINUAM EXISTINDO e abertas para quem as opera —
 * o staff conduz as seis fases — só saem do alcance do cliente
 * (`useCoreRole().isOwner` / `isLeader`). Aqui não se apaga tela nenhuma:
 * restringe-se exposição e acesso.
 *
 * Regra em um lugar porque são dois leitores: a `ClienteSidebar` decide o
 * que desenhar e o `CoreLayout` decide o que deixa abrir. Fora da barra, o
 * Mapa só leva ao quadro.
 */

/** Rótulo da linha de entrada na barra do cliente (era "Início"). */
export const CLIENTE_MAPA_LABEL = "Mapa do CORE";

/** Rótulo da segunda porta — o quadro da Execução Guiada. */
export const CLIENTE_EXECUCAO_LABEL = "Plano de execução";

/** O Plano de Execução do cliente, relativo a `/core/engagements/:id`. */
export const CLIENTE_EXECUCAO_SUFIXO = "/kanban";

export const CLIENTE_PROTOCOLO90_LABEL = "Protocolo 90s";

export const CLIENTE_PROTOCOLO90_SUFIXO = "/protocolo-90s";

/** Quem lê a visão do cliente: o dono ou um líder do time dele. */
export type PapelDoCliente = "dono" | "lider";

/**
 * Sufixos liberados, relativos a `/core/engagements/:id`:
 *
 *   ""          o Mapa do CORE — a página de entrada.
 *   "/kanban"   o Plano de execução (o quadro Kanban).
 *   "/termo"    o Termo de Alinhamento, SÓ PARA O DONO. Entra de propósito
 *               mesmo fora da barra: é o portão do primeiro acesso —
 *               `EngagementDetail` redireciona o dono para cá até a
 *               assinatura, e sem ele o dono novo ficaria preso num
 *               pingue-pongue de redirects, sem conseguir assinar e sem
 *               conseguir entrar. O líder não assina nem passa pelo portão.
 */
const SUFIXOS_DO_CLIENTE: Record<PapelDoCliente, readonly string[]> = {
  dono: ["", CLIENTE_EXECUCAO_SUFIXO, CLIENTE_PROTOCOLO90_SUFIXO, "/termo"],
  lider: ["", CLIENTE_EXECUCAO_SUFIXO, CLIENTE_PROTOCOLO90_SUFIXO],
};

const RAIZ_DO_ACOMPANHAMENTO = /^\/core\/engagements\/[^/]+/;

/**
 * O cliente pode abrir esta URL?
 *
 * `/core` entra porque é só despacho: o `CoreDashboard` manda o cliente para
 * o acompanhamento dele e não desenha nada no caminho. `/core/engagements`
 * (a lista) não entra — é a carteira do staff.
 *
 * Sufixo liberado vale para as filhas dele, e a comparação é por SEGMENTO:
 * `/kanban` não libera um futuro `/kanban-interno`.
 */
export function clientePodeAbrir(
  pathname: string,
  papel: PapelDoCliente = "dono",
): boolean {
  const limpo = pathname.replace(/\/+$/, "");
  if (limpo === "/core") return true;
  const raiz = RAIZ_DO_ACOMPANHAMENTO.exec(limpo);
  if (!raiz) return false;
  const resto = limpo.slice(raiz[0].length);
  return SUFIXOS_DO_CLIENTE[papel].some(
    (sufixo) =>
      resto === sufixo || (sufixo !== "" && resto.startsWith(`${sufixo}/`)),
  );
}
