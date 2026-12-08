/**
 * BRL-349 — ponte leve para saber qual chat está aberto no momento.
 *
 * A conversa aberta é state local da página de inbox (`selectedCompanyId`),
 * mas o alerta de nova mensagem é montado no layout e não enxerga esse state.
 * Este singleton expõe o chat aberto para o alerta suprimir a notificação
 * quando o staff já está respondendo aquele cliente.
 *
 * Sem estado React de propósito: o alerta só precisa LER o valor no instante
 * em que dispararia a notificação — não precisa re-renderizar quando muda.
 */
export interface ActiveChat {
  product: string;
  companyId: string;
}

let active: ActiveChat | null = null;

export function setActiveChat(value: ActiveChat | null): void {
  active = value;
}

export function getActiveChat(): ActiveChat | null {
  return active;
}
