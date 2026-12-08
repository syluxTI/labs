// Produtos de EVENTO (Atlas, Pulso, Maestro-evento) para o diálogo do Hub em
// que o administrador escolhe o evento de cada usuário. O estado vem de
// `admin_event_products_state` e as mudanças vão por `admin_set_event_product`
// (migration 20261017120000_hub_admin_produtos_de_evento).

/** Slug no banco — Pulso é o produto 'salus'. */
export type EventProductSlug = "atlas" | "salus" | "maestro";

export const EVENT_PRODUCTS: { slug: EventProductSlug; label: string; accent: string }[] = [
  { slug: "atlas", label: "Atlas", accent: "#8BBF4A" },
  { slug: "salus", label: "Pulso", accent: "#5EC3E6" },
  { slug: "maestro", label: "Maestro", accent: "#E63534" },
];

/** Valor do select quando o usuário fica sem o produto. */
export const NO_ACCESS = "none";
/** Estado atual "tem acesso, mas sem inscrição em evento" — só aparece, não é escolhível. */
export const ACCESS_WITHOUT_EVENT = "access";

export interface EventOption {
  id: string;
  name: string;
  slug: string;
  active: boolean;
}

export interface EventProductsMember {
  user_id: string;
  email: string | null;
  events: Record<EventProductSlug, string | null>;
  access: Record<EventProductSlug, boolean>;
  maestro_pago: boolean;
}

export interface EventProductsState {
  members: EventProductsMember[];
  entitlements: Partial<Record<EventProductSlug, { status: string; plan_id: string }>>;
  events: Record<EventProductSlug, EventOption[]>;
}

export type EventSelection = Record<EventProductSlug, string>;

export interface EventProductChange {
  product: EventProductSlug;
  /** null = remover o produto de evento do usuário. */
  eventId: string | null;
}

/** Seleção que representa o estado atual do membro. */
export function initialSelection(member: EventProductsMember): EventSelection {
  const pick = (slug: EventProductSlug) =>
    member.events[slug] ?? (member.access[slug] ? ACCESS_WITHOUT_EVENT : NO_ACCESS);
  return { atlas: pick("atlas"), salus: pick("salus"), maestro: pick("maestro") };
}

/** O que mudou entre o estado atual e a escolha do admin, em ordem fixa. */
export function selectionChanges(
  initial: EventSelection,
  current: EventSelection,
): EventProductChange[] {
  return EVENT_PRODUCTS.flatMap(({ slug }) => {
    const value = current[slug];
    if (value === initial[slug] || value === ACCESS_WITHOUT_EVENT) return [];
    return [{ product: slug, eventId: value === NO_ACCESS ? null : value }];
  });
}
