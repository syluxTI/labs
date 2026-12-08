-- BRL-352 · Pulso (Salus): hard-delete das atividades/blocos removidos do /pulso
-- + renumeração dos blocos sobreviventes para casar com o front.
--
-- Contexto: o branch ti/brl-352 removeu do /pulso blocos inteiros (Dia 1 · JTBD
-- e Pacto/Manifesto/Carta; Dia 3 · Finanças e Precificação) E atividades soltas
-- dentro de blocos que sobrevivem (d1-b2-cinco-porques, d1-b3-cinco-forcas,
-- d1-b3-okr, d1-b5-plano-sucessao, d3-b4-comportamentos-por-valor,
-- d3-b5-mapa-4-conversas, d3-b5-roteiro-conversa) e o bloco retired d3-b6-*
-- (Síntese/Dashboard/Plano-30d, virou o capstone Planejamento). Ao todo: 40
-- definitions, ~1037 submissões de ~110 usuários (contagem em prod 2026-07-22;
-- d3-b6 tem 0 submissões).
--
-- Política de dados (decidida com o time):
--   * Submissões dos removidos -> QUARENTENA em salus.activity_submissions_archive
--     (mesma tabela/《padrão》 do admin_reset_submissions; SEM FK para definitions,
--     então sobrevive ao delete). reset_reason marca a origem; reset_by = NULL
--     (ação de migração, não de um admin).
--   * Snapshot das definitions removidas em quarantine.* (proveniência) antes do
--     hard-delete. Política da quarentena: ~30 dias sem erro em prod -> drop.
--   * Blocos sobreviventes renumerados para bater com o front:
--       Dia 1: b5 (Liderança)            -> b4
--       Dia 3: b3 (Saúde)                -> b1
--              b4 (Cultura)              -> b2
--              b5 (Pessoas/MARCA)        -> b3
--     Renumeração reescreve o slug (d3-b3-* -> d3-b1-*) E a coluna bloco_id. A FK
--     activity_submissions.activity_key -> activity_definitions é ON UPDATE
--     CASCADE, então o rename do slug propaga sozinho para as submissões; o
--     bloco_id das submissões é sincronizado explícito ao final.
--
-- Ordem importa: apaga os removidos ANTES de renumerar, senão o rename
-- d3-b3->d3-b1 colidiria com a Finanças (d3-b1) ainda viva, e o delete de
-- 'd3-b1-%' apagaria a Saúde recém-renomeada.
--
-- Escopo: SOMENTE Salus/Pulso. Atlas (atlas.*) fica intocado de propósito.
-- Idempotência: NÃO é idempotente por natureza (rename destrutivo). Roda uma vez
-- via merge na main. Reaplicar em um banco já renumerado é no-op nos deletes
-- (linhas já não existem) e no-op nos renames (padrões 'd1-b5-%'/'d3-b3-%' etc.
-- já não casam), então é seguro, mas não gera novo efeito.

begin;

create schema if not exists quarantine;

-- ── 0) Conjunto canônico dos activity_keys removidos ────────────────────────
create temporary table _brl352_removed (activity_key text primary key);
insert into _brl352_removed (activity_key)
select activity_key
from salus.activity_definitions
where activity_key in (
        'd1-b2-cinco-porques',
        'd1-b3-cinco-forcas', 'd1-b3-okr',
        'd1-b4-jtbd', 'd1-b4-service-blueprint', 'd1-b4-conexao-jtbd-blueprint',
        'd1-b5-plano-sucessao',
        'd1-b6-pacto', 'd1-b6-manifesto', 'd1-b6-carta-futuro',
        'd3-b4-comportamentos-por-valor',
        'd3-b5-mapa-4-conversas', 'd3-b5-roteiro-conversa'
      )
   or activity_key like 'd3-b1-%'   -- Dia 3 · Finanças (bloco inteiro)
   or activity_key like 'd3-b2-%'   -- Dia 3 · Precificação (bloco inteiro)
   or activity_key like 'd3-b6-%';  -- Dia 3 · Síntese/Dashboard/Plano-30d (retired, 0 submissões)

-- ── 1) Quarentena das submissões dos removidos ──────────────────────────────
insert into salus.activity_submissions_archive
  (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
   created_at, reset_by, reset_reason)
select s.id, s.user_id, s.activity_key, s.day, s.bloco_id, s.input, s.output,
       s.model, s.created_at, null,
       'BRL-352 · atividade/bloco removido do /pulso (hard-delete)'
from salus.activity_submissions s
where s.activity_key in (select activity_key from _brl352_removed);

delete from salus.activity_submissions s
where s.activity_key in (select activity_key from _brl352_removed);

-- ── 2) Snapshot + hard-delete das definitions removidas ─────────────────────
create table if not exists quarantine._salus_activity_definitions_brl352_20260722
  (like salus.activity_definitions including defaults);

insert into quarantine._salus_activity_definitions_brl352_20260722
select d.*
from salus.activity_definitions d
where d.activity_key in (select activity_key from _brl352_removed);

comment on table quarantine._salus_activity_definitions_brl352_20260722 is
  'BRL-352: 40 definitions removidas do /pulso (Salus) em 2026-07-22. Submissões correspondentes em salus.activity_submissions_archive (reset_reason BRL-352). Política: ~30 dias sem erro em prod -> drop definitivo.';

delete from salus.activity_definitions d
where d.activity_key in (select activity_key from _brl352_removed);

-- ── 3) Renumeração dos blocos sobreviventes (slug + bloco_id) ───────────────
-- CASCADE propaga o rename de activity_key para salus.activity_submissions.
-- Cada alvo (d1-b4, d3-b1, d3-b2) já foi liberado no passo 2; d3-b3 é liberado
-- pelo rename d3-b3->d3-b1 antes de d3-b5->d3-b3.

-- Dia 1 · Liderança: b5 -> b4
update salus.activity_definitions
   set activity_key = replace(activity_key, 'd1-b5-', 'd1-b4-'), bloco_id = 4
 where activity_key like 'd1-b5-%';

-- Dia 3 · Saúde: b3 -> b1
update salus.activity_definitions
   set activity_key = replace(activity_key, 'd3-b3-', 'd3-b1-'), bloco_id = 1
 where activity_key like 'd3-b3-%';

-- Dia 3 · Cultura: b4 -> b2
update salus.activity_definitions
   set activity_key = replace(activity_key, 'd3-b4-', 'd3-b2-'), bloco_id = 2
 where activity_key like 'd3-b4-%';

-- Dia 3 · Pessoas/MARCA: b5 -> b3 (d3-b3 já vago após o rename acima)
update salus.activity_definitions
   set activity_key = replace(activity_key, 'd3-b5-', 'd3-b3-'), bloco_id = 3
 where activity_key like 'd3-b5-%';

-- Sincroniza bloco_id das submissões (o CASCADE só ajusta activity_key).
update salus.activity_submissions s
   set bloco_id = d.bloco_id
  from salus.activity_definitions d
 where d.activity_key = s.activity_key
   and s.bloco_id is distinct from d.bloco_id;

-- Compacta order_in_block (1..N) por bloco, fechando os buracos deixados pelas
-- atividades removidas (ex.: Dia 1 · Bloco 3 ficou só com o BMC, que estava na
-- ordem 2 -> vira 1). Só as linhas fora de posição são tocadas, e cada alvo é
-- vago, então não colide com uq_salus_activity_definitions_position.
with ranked as (
  select activity_key,
         row_number() over (partition by day, bloco_id order by order_in_block) as rn
  from salus.activity_definitions
  where day in (1, 3)
)
update salus.activity_definitions d
   set order_in_block = r.rn
  from ranked r
 where r.activity_key = d.activity_key
   and d.order_in_block <> r.rn;

-- ── 4) Documentos consolidados de bloco (salus-bloco-output) ────────────────
-- Defensivo: em prod há 0 docs hoje, mas mantém a numeração coerente caso algum
-- seja gerado antes do deploy. Remove os de blocos apagados; remapeia os
-- renumerados na mesma ordem dos renames (3,3->3,1 antes de 3,5->3,3).
insert into salus.activity_submissions_archive
  (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
   created_at, reset_by, reset_reason)
select s.id, s.user_id, s.activity_key, s.day, s.bloco_id, s.input, s.output,
       s.model, s.created_at, null,
       'BRL-352 · doc de bloco removido do /pulso (hard-delete)'
from salus.activity_submissions s
where s.activity_key = 'salus-bloco-output'
  and ((s.day = 1 and s.bloco_id in (4, 6)) or (s.day = 3 and s.bloco_id in (1, 2)));

delete from salus.activity_submissions s
where s.activity_key = 'salus-bloco-output'
  and ((s.day = 1 and s.bloco_id in (4, 6)) or (s.day = 3 and s.bloco_id in (1, 2)));

update salus.activity_submissions set bloco_id = 4 where activity_key = 'salus-bloco-output' and day = 1 and bloco_id = 5;
update salus.activity_submissions set bloco_id = 1 where activity_key = 'salus-bloco-output' and day = 3 and bloco_id = 3;
update salus.activity_submissions set bloco_id = 2 where activity_key = 'salus-bloco-output' and day = 3 and bloco_id = 4;
update salus.activity_submissions set bloco_id = 3 where activity_key = 'salus-bloco-output' and day = 3 and bloco_id = 5;

drop table _brl352_removed;

commit;
