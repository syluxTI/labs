export type ActiveProduct =
  | 'home'
  | 'vanguard'
  | 'maestro'
  | 'core'
  | 'atlas'
  | 'pulso'
  | 'match'
  | 'academia'
  | 'talentos'
  | 'eventos';

export type StaffRole = 'admin' | 'director' | 'consultant' | 'cs';

const PRODUCT_COLORS = {
  home: '#FFD633',
  vanguard: '#93000E',
  maestro: '#E63534',
  core: '#E6BE29',
  atlas: '#8BBF4A',
  pulso: '#5EC3E6',
  match: '#0EA5E9',
  // Bloco 1: a Academia herda a paleta do Vanguard de propósito. Trocar aqui e
  // no bloco .academia-theme do index.css quando a marca própria existir.
  academia: '#93000E',
  talentos: '#D99B38',
  // Eventos não é um produto — é onde os checkouts nascem. Roxo justamente pra
  // não ser confundido com nenhuma das cores de produto.
  eventos: '#A855F7',
} as const;

export function productColor(product: ActiveProduct): string {
  return PRODUCT_COLORS[product];
}

export function inferActiveProduct(pathname: string): ActiveProduct {
  if (pathname.startsWith('/hub')) return 'home';
  // /vanguard é o portal canônico (role-aware via VanguardDispatch).
  // /admin e /consultor seguem como redirects legados.
  if (
    pathname.startsWith('/vanguard') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/consultor')
  )
    return 'vanguard';
  if (pathname.startsWith('/maestro')) return 'maestro';
  if (pathname.startsWith('/core')) return 'core';
  if (pathname.startsWith('/atlas')) return 'atlas';
  if (pathname.startsWith('/pulso')) return 'pulso';
  if (pathname.startsWith('/match')) return 'match';
  if (pathname.startsWith('/academia')) return 'academia';
  if (pathname.startsWith('/talentos')) return 'talentos';
  if (pathname.startsWith('/eventos')) return 'eventos';
  return 'home';
}

// Portal canônico do Vanguard para qualquer papel — VanguardDispatch resolve
// o conteúdo conforme o role. (/admin e /consultor são redirects legados.)
export function vanguardPortalFor(_role: StaffRole | null): string {
  return '/vanguard';
}

// O BRL Hub é o destino "home" de toda a equipe interna.
export function homeDestinationFor(_role: StaffRole | null): string {
  return '/hub';
}
