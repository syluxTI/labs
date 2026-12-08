-- Phase 5 of CORE Diagnostic Pipeline: matriz de decisão storage.
--
-- One row per cycle. Holds the computed output of `core-compute-matriz`:
-- pilar scores → Índice CORE → impacto/viabilidade/sustentação → pilar
-- principal/secundário + ciclo recomendado + travamento flag.
--
-- The JSONB columns mirror the shape returned by `decideMatriz()` in
-- `src/lib/core-matriz.ts`. Plain columns are surfaced for the matriz UI
-- + indexes.

create table if not exists core.matriz_decisao (
  cycle_id uuid primary key references core.cycles(id) on delete cascade,

  -- Per-pilar scores. { receita: 3.4 | null, operacao: 2.8, ... }
  pilar_scores jsonb not null,
  indice_core numeric(3,2),
  indice_classificacao text check (indice_classificacao in ('travado','instavel','estruturando','escalavel')),
  financeiro_score numeric(3,2),

  -- Filtro financeiro per pilar. { receita: true|false, ... }
  filtro_financeiro_by_pilar jsonb not null default '{}',

  -- Impacto per pilar (total + components). null when pilar excluded.
  impacto_by_pilar jsonb not null default '{}',

  -- Viabilidade and sustentação may be null until staff fills them in.
  viabilidade jsonb,
  sustentacao jsonb,

  -- Decision surface.
  travado boolean not null default false,
  corte text check (corte in ('1pilar-3krs','2pilares-4krs','2pilares-5krs')),
  pilar_principal text check (pilar_principal in ('receita','operacao','pessoas','gestao')),
  pilar_secundario text check (pilar_secundario in ('receita','operacao','pessoas','gestao')),
  desempate_por_efeito_dominio boolean not null default false,

  -- Soft warnings the UI surfaces. Array of short strings.
  warnings jsonb not null default '[]',

  computed_at timestamptz not null default now(),
  computed_by_model text  -- agent that ran the §A9 decision (or NULL for pure compute)
);

comment on table core.matriz_decisao is
  'CORE_Ref_Calculo §A2-A9 output: aggregates subcriterio_scores into pilar averages, Índice CORE, impacto/viabilidade/sustentação and the final pilar principal/secundário decision per cycle.';

-- RLS: same shape as core.subcriterio_scores (staff full, owner read).
alter table core.matriz_decisao enable row level security;

create policy "core.matriz_decisao: staff full access"
  on core.matriz_decisao for all
  using (is_internal_staff(auth.uid()));

create policy "core.matriz_decisao: owner read"
  on core.matriz_decisao for select
  using (
    exists (
      select 1 from core.cycles c
      join core.engagements e on e.id = c.engagement_id
      where c.id = matriz_decisao.cycle_id
        and e.owner_user_id = auth.uid()
    )
  );

grant select on core.matriz_decisao to authenticated;
grant all on core.matriz_decisao to service_role;
