-- Realign Pulso (salus) Dia 3 — Bloco 3/4 activity submissions after the
-- activity-fields "shift-by-one" fix.
--
-- Context: the field definitions for d3-b3-acordo-saude and the four Bloco-4
-- activities were displaced by one slot, so every form rendered under the wrong
-- activity_key. Users therefore submitted real answers that landed under the
-- wrong activity. This migration re-keys each existing submission to the
-- activity whose (now-corrected) form actually matches the stored field keys,
-- so no user answer is orphaned by the frontend fix.
--
-- Mapping (by the field-key SIGNATURE that uniquely identifies each form):
--   culture "declarada vs vivida"  (quantos_do_meu_time…)      -> d3-b4-diagnostico-cultura   (bloco 4)
--   4 elementos                    (valores_documentados…)     -> d3-b4-quatro-elementos       (bloco 4)
--   rituais audit                  (reuniao_de_metricas…)      -> d3-b4-rituais                (bloco 4)
--   valores -> comportamentos      (valor_1 + como_vou_corrigir)-> d3-b4-comportamentos-por-valor (bloco 4)
--   mito (duplicate form)          (qual_dos_5_mitos…)         -> d3-b5-mito (bloco 5) + field-key rename
--
-- After this runs, d3-b3-acordo-saude correctly has ZERO submissions — the new
-- health-goals form never existed before, so there is no historical data for it.
--
-- Safety:
--   * Every affected row is first copied verbatim into
--     salus._backup_d3_realign_20260621 (RLS-locked), so the change is fully
--     reversible.
--   * Each UPDATE is guarded by a form-unique signature key (via jsonb_exists)
--     and only fires when the activity_key differs, so the migration is
--     idempotent and safe to replay (e.g. supabase db reset) without
--     double-shifting.

begin;

-- 1) Reversible snapshot of every affected row (idempotent insert).
create table if not exists salus._backup_d3_realign_20260621
  (like salus.activity_submissions including defaults);

alter table salus._backup_d3_realign_20260621 enable row level security;  -- deny API access; service role only

insert into salus._backup_d3_realign_20260621
select s.*
from salus.activity_submissions s
where s.activity_key in (
  'd3-b3-acordo-saude', 'd3-b4-diagnostico-cultura', 'd3-b4-quatro-elementos',
  'd3-b4-rituais', 'd3-b4-comportamentos-por-valor', 'd3-b5-mito'
)
and not exists (
  select 1 from salus._backup_d3_realign_20260621 b where b.id = s.id
);

-- 2) Re-key by form signature. Each signature key belongs to exactly one form,
--    so the five statements operate on disjoint row sets.

-- culture "declarada vs vivida" -> d3-b4-diagnostico-cultura
update salus.activity_submissions
set activity_key = 'd3-b4-diagnostico-cultura', day = 3, bloco_id = 4
where jsonb_exists(input->'fields', 'quantos_do_meu_time_saberia_listar_os_va')
  and activity_key is distinct from 'd3-b4-diagnostico-cultura';

-- 4 elementos -> d3-b4-quatro-elementos
update salus.activity_submissions
set activity_key = 'd3-b4-quatro-elementos', day = 3, bloco_id = 4
where jsonb_exists(input->'fields', 'valores_documentados_e_vividos')
  and activity_key is distinct from 'd3-b4-quatro-elementos';

-- rituais audit -> d3-b4-rituais
update salus.activity_submissions
set activity_key = 'd3-b4-rituais', day = 3, bloco_id = 4
where jsonb_exists(input->'fields', 'reuniao_de_metricas_daily_weekly')
  and activity_key is distinct from 'd3-b4-rituais';

-- valores -> comportamentos -> d3-b4-comportamentos-por-valor
update salus.activity_submissions
set activity_key = 'd3-b4-comportamentos-por-valor', day = 3, bloco_id = 4
where jsonb_exists(input->'fields', 'valor_1')
  and jsonb_exists(input->'fields', 'como_vou_corrigir')
  and activity_key is distinct from 'd3-b4-comportamentos-por-valor';

-- mito (duplicate form) -> d3-b5-mito, renaming the 3 field keys to the
-- canonical d3-b5-mito names so the saved answers render in that form.
update salus.activity_submissions
set activity_key = 'd3-b5-mito', day = 3, bloco_id = 5,
    input = jsonb_set(
      input,
      '{fields}',
      ((input->'fields')
        - 'qual_dos_5_mitos_mais_te_paralisa_hoje'
        - 'ultima_conversa_dificil_que_voce_evitou_'
        - 'quem_e_o_colaborador_com_quem_voce_preci')
      || jsonb_strip_nulls(jsonb_build_object(
           'mito_dominante',                          input->'fields'->'qual_dos_5_mitos_mais_te_paralisa_hoje',
           'ultima_conversa_evitada_ha_quanto_tempo', input->'fields'->'ultima_conversa_dificil_que_voce_evitou_',
           'colaborador_da_conversa_adiada',          input->'fields'->'quem_e_o_colaborador_com_quem_voce_preci'
         ))
    )
where jsonb_exists(input->'fields', 'qual_dos_5_mitos_mais_te_paralisa_hoje');

commit;
