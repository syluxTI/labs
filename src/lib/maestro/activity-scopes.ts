// Static frontend mirror of the maestro.activity_definitions seed.
// Source of truth for the *DB* lives in
// supabase/migrations/20260506000000_maestro_activity_scope.sql; this file
// has to stay in sync with it. Kept in code so the mind-map (and any other
// scope-aware UI) can render instantly without a network round-trip and
// without surfacing "failed to load" pills when the catalog query stalls.

import type { ActivityDefinition, ActivityScope } from '@/hooks/maestro/useActivityDefinitions';

export const ACTIVITY_SCOPES: ActivityDefinition[] = [
  // Foundation (Manual 1) + live event — user-scoped
  { activity_key: 'bloco-1-prompt-inicial',                scope: 'user' },
  { activity_key: 'bloco-1-prompt-estruturado',            scope: 'user' },
  { activity_key: 'turing-event-chat',                     scope: 'user' },
  { activity_key: 'bloco-8-zmot-reveal',                   scope: 'user' },
  { activity_key: 'bloco-8-perfil-pessoal',                scope: 'user' },

  // Branding (Manual 2)
  { activity_key: 'bloco-2-audit-10-dimensoes',            scope: 'product' },
  { activity_key: 'bloco-2-iceberg-mapping',               scope: 'product' },
  { activity_key: 'bloco-3-missao',                        scope: 'business' },
  { activity_key: 'bloco-3-visao',                         scope: 'business' },
  { activity_key: 'bloco-3-valores',                       scope: 'business' },
  { activity_key: 'bloco-3-golden-circle',                 scope: 'product' },
  { activity_key: 'bloco-4-posicionamento',                scope: 'product' },
  { activity_key: 'bloco-4-cinco-formas',                  scope: 'product' },
  { activity_key: 'bloco-5-brand-story',                   scope: 'product' },
  { activity_key: 'bloco-5-tom-de-voz',                    scope: 'product' },
  { activity_key: 'bloco-5-personalidade',                 scope: 'product' },
  { activity_key: 'bloco-6-jornada-cliente',               scope: 'product' },
  { activity_key: 'bloco-6-touchpoints',                   scope: 'product' },
  { activity_key: 'bloco-7-calendario-conteudo',           scope: 'product' },
  { activity_key: 'bloco-9-impacto-branding',              scope: 'product' },

  // Marketing (Manual 3)
  { activity_key: 'mkt-bloco-1-diagnostico-empresario',    scope: 'product' },
  { activity_key: 'mkt-bloco-2-atrito-jornada',            scope: 'product' },
  { activity_key: 'mkt-bloco-3-swot',                      scope: 'product' },
  { activity_key: 'mkt-bloco-4-canais-midia',              scope: 'product' },
  { activity_key: 'mkt-bloco-4-ia-anuncios',               scope: 'product' },
  { activity_key: 'mkt-bloco-5-email-nutricao',            scope: 'product' },
  { activity_key: 'mkt-bloco-5-isca-digital',              scope: 'product' },
  { activity_key: 'mkt-bloco-5-oferta-irresistivel',       scope: 'product' },
  { activity_key: 'mkt-bloco-5-stack-marketing',           scope: 'business' },
  { activity_key: 'mkt-bloco-7-dashboard',                 scope: 'business' },

  // Sales (Manual 4)
  { activity_key: 'vendas-bloco-1-mapa-consciencia',       scope: 'business' },
  { activity_key: 'vendas-bloco-1-organograma',            scope: 'business' },
  { activity_key: 'vendas-bloco-3-icp',                    scope: 'product' },
  { activity_key: 'vendas-bloco-5-eisenhower',             scope: 'business' },
  { activity_key: 'vendas-bloco-5-time-comercial',         scope: 'business' },
  { activity_key: 'vendas-bloco-5-proxima-contratacao',    scope: 'business' },
  { activity_key: 'vendas-bloco-6-mapa-objecoes',          scope: 'product' },
  { activity_key: 'vendas-bloco-6-stack-tecnologia',       scope: 'business' },
  { activity_key: 'vendas-bloco-9-mql-sql-sla',            scope: 'product' },
  { activity_key: 'vendas-bloco-9-playbook-diagnostico',   scope: 'product' },
  { activity_key: 'vendas-bloco-10-regua-relacionamento',  scope: 'product' },

  // IA Prática (Manual 5)
  { activity_key: 'ia-bloco-2-radar-gargalos',             scope: 'business' },
  { activity_key: 'ia-bloco-3-blueprint-automacao',        scope: 'business' },
  { activity_key: 'ia-bloco-5-raio-x-pipeline',            scope: 'product' },
  { activity_key: 'ia-bloco-7-governanca-ia',              scope: 'business' },
  { activity_key: 'ia-bloco-7-maturidade-ia',              scope: 'business' },
];

// Convenience lookup map for callers that need O(1) scope resolution.
export const SCOPE_BY_ACTIVITY_KEY: Map<string, ActivityScope> = new Map(
  ACTIVITY_SCOPES.map((d) => [d.activity_key, d.scope]),
);
