-- Phase 4 of CORE Diagnostic Pipeline: per-pillar agent scoring storage.
--
-- One row per (cycle, pilar, subcritério, respondent_kind, respondent_id):
--   - dono rows have respondent_id = NULL (a cycle has one dono interview)
--   - leader rows have respondent_id = the leader_contact.id
--
-- The 5 pilar agents (src/data/core/consultores/*.ts) read the cycle's
-- extractions (core.meetings.extraction.blocks[*].subcriterio_assignments)
-- and emit a nota 1–5 per subcritério per respondent. Confidence flag
-- captures how strong the evidence was (e.g. "low" when leader is
-- missing for a sector).

create table if not exists core.subcriterio_scores (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references core.cycles(id) on delete cascade,
  pilar text not null check (pilar in ('receita','operacao','pessoas','gestao','financeiro')),
  subcriterio text not null,
  respondent_kind text not null check (respondent_kind in ('dono','leader')),
  respondent_id uuid references core.leader_contacts(id) on delete set null,
  nota smallint not null check (nota between 1 and 5),
  rationale text,
  confidence text not null default 'medium' check (confidence in ('high','medium','low')),
  scored_at timestamptz not null default now(),
  scored_by_model text,  -- e.g. "claude-opus-4-7"
  -- One row per (cycle, pilar, subcriterio, respondent_kind, respondent_id).
  -- The leader respondent_id participates in the unique key, so multiple
  -- leaders within the same cycle each get their own row per subcritério.
  -- For dono rows, respondent_id is NULL — coalesce in the index handles
  -- the NULL-vs-NULL uniqueness Postgres normally allows.
  unique (cycle_id, pilar, subcriterio, respondent_kind, respondent_id)
);

create index if not exists subcriterio_scores_cycle_pilar_idx
  on core.subcriterio_scores (cycle_id, pilar);

comment on table core.subcriterio_scores is
  'Per-subcritério scores 1–5 emitted by the pilar agent consultants. '
  'Aggregation feeds core-compute-matriz (Phase 5) → Índice CORE + decisão.';

-- RLS: mirror the pattern from core.meetings — staff full access,
-- owner read-only on their engagement's cycles, leaders see nothing.
alter table core.subcriterio_scores enable row level security;

create policy "core.subcriterio_scores: staff full access"
  on core.subcriterio_scores for all
  using (is_internal_staff(auth.uid()));

create policy "core.subcriterio_scores: owner read"
  on core.subcriterio_scores for select
  using (
    exists (
      select 1 from core.cycles c
      join core.engagements e on e.id = c.engagement_id
      where c.id = subcriterio_scores.cycle_id
        and e.owner_user_id = auth.uid()
    )
  );

grant select on core.subcriterio_scores to authenticated;
grant all on core.subcriterio_scores to service_role;
