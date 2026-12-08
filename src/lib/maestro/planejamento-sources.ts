// Activities whose submissions feed the Planejamento — a 30-day
// implementation PDF, surfaced as a dedicated module on the Maestro
// dashboard. Covers Manuais 1-3: Branding, Marketing, Vendas. The old
// Manual 1 (Essenciais de IA) is excluded — those are prerequisite
// practice activities, not capstone material — same call as the
// Playbook. Manual 5 (IA para Negócios / IA Prática) is also excluded.
//
// Planejamento is a SEPARATE document from the Playbook (which is the
// walkthrough of every bloco). The source list is intentionally
// duplicated from playbook-sources so the two features can diverge.
//
// This list is duplicated in
// supabase/functions/maestro-planejamento/index.ts — keep the two files
// in sync when activities are added or renamed. Deno can't import from
// `src/`, which is why the duplication exists.

export const PLANEJAMENTO_SOURCE_KEYS = [
  // Manual 1 — Branding
  'bloco-2-audit-10-dimensoes',
  'bloco-2-iceberg-mapping',
  'bloco-3-missao',
  'bloco-3-visao',
  'bloco-3-valores',
  'bloco-3-golden-circle',
  'bloco-4-posicionamento',
  'bloco-4-cinco-formas',
  'bloco-5-brand-story',
  'bloco-5-tom-de-voz',
  'bloco-5-personalidade',
  'bloco-6-touchpoints',
  'bloco-6-jornada-cliente',
  'bloco-7-calendario-conteudo',
  'bloco-8-perfil-pessoal',
  'bloco-8-zmot-reveal',
  'bloco-9-impacto-branding',

  // Manual 2 — Marketing
  'mkt-bloco-1-diagnostico-empresario',
  'mkt-bloco-2-atrito-jornada',
  'mkt-bloco-3-swot',
  'mkt-bloco-4-canais-midia',
  'mkt-bloco-4-ia-anuncios',
  'mkt-bloco-5-isca-digital',
  'mkt-bloco-5-oferta-irresistivel',
  'mkt-bloco-5-stack-marketing',
  'mkt-bloco-5-email-nutricao',
  'mkt-bloco-7-dashboard',

  // Manual 3 — Vendas
  'vendas-bloco-1-mapa-consciencia',
  'vendas-bloco-1-organograma',
  'vendas-bloco-3-icp',
  'vendas-bloco-5-eisenhower',
  'vendas-bloco-5-proxima-contratacao',
  'vendas-bloco-5-time-comercial',
  'vendas-bloco-6-mapa-objecoes',
  'vendas-bloco-6-stack-tecnologia',
  'vendas-bloco-9-mql-sql-sla',
  'vendas-bloco-9-playbook-diagnostico',
  'vendas-bloco-10-regua-relacionamento',
] as const;

export type PlanejamentoSourceKey = (typeof PLANEJAMENTO_SOURCE_KEYS)[number];

export const PLANEJAMENTO_SOURCE_LABELS: Record<PlanejamentoSourceKey, string> = {
  'bloco-2-audit-10-dimensoes': 'Auditoria 10 Dimensões de Marca',
  'bloco-2-iceberg-mapping': 'Iceberg da Marca',
  'bloco-3-missao': 'Missão',
  'bloco-3-visao': 'Visão',
  'bloco-3-valores': 'Valores',
  'bloco-3-golden-circle': 'Golden Circle',
  'bloco-4-posicionamento': 'Posicionamento',
  'bloco-4-cinco-formas': 'Cinco Formas de Diferenciação',
  'bloco-5-brand-story': 'Brand Story',
  'bloco-5-tom-de-voz': 'Tom de Voz',
  'bloco-5-personalidade': 'Personalidade de Marca',
  'bloco-6-touchpoints': 'Touchpoints',
  'bloco-6-jornada-cliente': 'Jornada do Cliente',
  'bloco-7-calendario-conteudo': 'Calendário de Conteúdo',
  'bloco-8-perfil-pessoal': 'Perfil Pessoal do Empresário',
  'bloco-8-zmot-reveal': 'ZMOT — Presença Digital',
  'bloco-9-impacto-branding': 'Impacto do Branding',

  'mkt-bloco-1-diagnostico-empresario': 'Diagnóstico do Empresário',
  'mkt-bloco-2-atrito-jornada': 'Atrito na Jornada',
  'mkt-bloco-3-swot': 'SWOT',
  'mkt-bloco-4-canais-midia': 'Canais de Mídia',
  'mkt-bloco-4-ia-anuncios': 'IA para Anúncios',
  'mkt-bloco-5-isca-digital': 'Isca Digital',
  'mkt-bloco-5-oferta-irresistivel': 'Oferta Irresistível',
  'mkt-bloco-5-stack-marketing': 'Stack de Marketing',
  'mkt-bloco-5-email-nutricao': 'E-mail de Nutrição',
  'mkt-bloco-7-dashboard': 'Dashboard de Marketing',

  'vendas-bloco-1-mapa-consciencia': 'Mapa de Consciência Comercial',
  'vendas-bloco-1-organograma': 'Organograma',
  'vendas-bloco-3-icp': 'ICP (Perfil de Cliente Ideal)',
  'vendas-bloco-5-eisenhower': 'Matriz de Eisenhower',
  'vendas-bloco-5-proxima-contratacao': 'Próxima Contratação',
  'vendas-bloco-5-time-comercial': 'Time Comercial',
  'vendas-bloco-6-mapa-objecoes': 'Mapa de Objeções',
  'vendas-bloco-6-stack-tecnologia': 'Stack de Tecnologia (Vendas)',
  'vendas-bloco-9-mql-sql-sla': 'MQL/SQL/SLA',
  'vendas-bloco-9-playbook-diagnostico': 'Playbook Diagnóstico',
  'vendas-bloco-10-regua-relacionamento': 'Régua de Relacionamento',
};

export const PLANEJAMENTO_SOURCE_COUNT = PLANEJAMENTO_SOURCE_KEYS.length;

export const PLANEJAMENTO_ACTIVITY_KEY = 'maestro-planejamento';
