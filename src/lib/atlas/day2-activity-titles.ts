// Friendly titles for the 13 Day-2 Maestro-embedded activities. Day-2
// submissions live in `maestro.activity_submissions`, and that schema's
// `activity_definitions` table has no `title` column — so neither the
// per-day doc generator nor the Atlas Planejamento can read titles from
// the DB for these keys. This module is the single source of truth on
// the frontend.
//
// The same map is duplicated as DAY2_ACTIVITY_TITLES inside
// `supabase/functions/atlas-dia-output/index.ts` and
// `supabase/functions/atlas-planejamento/index.ts` (Deno can't import
// from `src/`). When you change a title here, update both edge functions.
// The unit test in `src/lib/atlas/__tests__/dia-output-sources.test.ts`
// asserts the three copies stay in sync.

export const DAY2_ACTIVITY_TITLES: Record<string, string> = {
  'bloco-2-iceberg-mapping': 'Iceberg da Marca',
  'bloco-4-posicionamento': 'Posicionamento',
  'bloco-3-missao': 'Missão',
  'bloco-3-visao': 'Visão',
  'bloco-3-valores': 'Valores',
  'bloco-5-brand-story': 'Brand Story',
  'vendas-bloco-3-icp': 'ICP — Perfil de Cliente Ideal',
  'bloco-6-jornada-cliente': 'Jornada do Cliente',
  'bloco-7-calendario-conteudo': 'Calendário de Conteúdo',
  'vendas-bloco-1-mapa-consciencia': 'Mapa de Consciência Comercial',
  'vendas-bloco-1-organograma': 'Organograma Comercial',
  'vendas-bloco-6-stack-tecnologia': 'Stack de Tecnologia (Vendas)',
  'vendas-bloco-6-mapa-objecoes': 'Mapa de Objeções',
};
