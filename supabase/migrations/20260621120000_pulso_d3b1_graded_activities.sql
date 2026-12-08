-- Pulso · Dia 3 · Bloco 1 — graded (gabaritadas) clinic-finance activities.
--
-- The block was reworked: Ferramentas 2→8 (Análise V/H, Fluxo de Caixa,
-- MC/PE, Ciclo, Endividamento, Pró-labore, Reserva) were replaced by seven
-- graded quiz/calc activities (No-Show, Glosas, NIP, erro de cadastro, perda
-- por TUSS, Pró-labore vs Lucros, Equiparação Hospitalar). The DRE calculator
-- (d3-b1-dre) is kept.
--
-- SalusActivity reads each activity's catalog row from
-- salus.activity_definitions; without a row the activity collapses to nothing.
-- Unlike the older d3-b1 keys (backfilled from atlas, present only in prod),
-- these rows are seeded with EXPLICIT values so the activities work both
-- locally (`npm run supabase:reset`) and in prod (merge to main).
--
-- kind = 'aplique_agora' (structured form, no system_prompt — satisfies the
-- activity_definitions_prompt_required check). Idempotent via PK.
--
-- The retired Ferramenta 2→8 catalog rows are intentionally left in place
-- (orphaned but harmless): they are no longer referenced by program.ts, and
-- deleting them would touch historical activity_submissions.
--
-- order_in_block: prod enforces a UNIQUE (day, bloco_id, order_in_block)
-- (uq_salus_activity_definitions_position) and the retired rows still occupy
-- positions 1–8. New rows are placed at 9–15 to avoid colliding with them.
-- (order_in_block is sort metadata only — the on-page render order comes from
-- the blocks[] array in src/data/salus/program.ts.)

INSERT INTO salus.activity_definitions
  (activity_key, kind, day, bloco_id, order_in_block, title)
VALUES
  ('d3-b1-no-show',                      'aplique_agora', 3, 1,  9, 'Cálculo de No-Show'),
  ('d3-b1-glosas',                       'aplique_agora', 3, 1, 10, 'Glosas: Plano de Ação'),
  ('d3-b1-nip',                          'aplique_agora', 3, 1, 11, 'NIP — Notificação de Intermediação Preliminar'),
  ('d3-b1-erro-cadastro',                'aplique_agora', 3, 1, 12, 'Impacto Financeiro de Erro de Cadastro'),
  ('d3-b1-perda-tuss',                   'aplique_agora', 3, 1, 13, 'Perda por Código TUSS Incorreto'),
  ('d3-b1-prolabore-distribuicao-quiz',  'aplique_agora', 3, 1, 14, 'Pró-Labore × Distribuição de Lucros'),
  ('d3-b1-equiparacao-hospitalar',       'aplique_agora', 3, 1, 15, 'Equiparação Hospitalar (Lucro Presumido)')
ON CONFLICT (activity_key) DO NOTHING;
