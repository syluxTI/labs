// Configuração do PWA do BRL Match (/m).

/** Prefixo de todas as rotas do PWA (basename do router). */
export const MATCH_PWA_BASE = "/m";

/** Por quantos dias uma empresa pulada no Descobrir some do deck. */
export const PASS_HIDE_DAYS = 30;

/**
 * Por quantos dias uma empresa nova de um setor do nosso interesse fica no
 * topo do Descobrir (contados do aviso).
 */
export const NEW_FOR_YOU_DAYS = 30;

/**
 * Chave pública VAPID do push. É pública por definição (vai no navegador); a
 * privada correspondente é o segredo MATCH_VAPID_PRIVATE_KEY das edge
 * functions. Trocar uma exige trocar a outra — e as inscrições antigas param
 * de funcionar (o app reinscreve sozinho na próxima abertura).
 */
export const VAPID_PUBLIC_KEY =
  (import.meta.env.VITE_MATCH_VAPID_PUBLIC_KEY as string | undefined) ??
  "BD5nZ0jaR9YSzA0Y2t30bDbD7xk1inUZFu4bk3FgCrziyKo-NjbYRonRWtJSQzCYAKiAct4z2muus5UbW89zTS4";

/** Limites espelhados do banco/editor do Match web. */
export const LIMITS = {
  displayName: 80,
  pitch: 200,
  productName: 80,
  productDescription: 280,
  productUrl: 500,
  productImages: 8,
  message: 4000,
} as const;
