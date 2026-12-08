-- Atlas · paridade estrutural com o Pulso: hard-delete das atividades/blocos
-- removidos do /atlas + renumeração do bloco de Liderança (Dia 1: b5 -> b4).
--
-- Contexto: o BRL-352 (migração 20260722120000) cortou o /pulso de 67 para 33
-- atividades e deixou o Atlas intocado de propósito. Esta migração aplica o
-- MESMO corte ao Atlas, para os dois produtos passarem a ter os mesmos módulos
-- e as mesmas atividades. O conteúdo editorial do Atlas NÃO é tocado: o texto
-- do /pulso foi reescrito para o setor de saúde e não entra aqui.
--
-- O que sai do Atlas (27 activity_keys no schema atlas; as 7 do Dia 2 vivem em
-- maestro.* e só somem do front):
--   Dia 1 · d1-b2-cinco-porques, d1-b3-cinco-forcas, d1-b3-okr,
--           d1-b4-* (JTBD + Service Blueprint + Conexão), d1-b5-plano-sucessao,
--           d1-b6-* (Pacto / Manifesto / Carta para o Futuro)
--   Dia 3 · d3-b1-* (Finanças, bloco inteiro), d3-b2-* (Precificação, idem),
--           d3-b4-comportamentos-por-valor, d3-b5-mapa-4-conversas,
--           d3-b5-roteiro-conversa
--   + d3-b6-* (Síntese/Dashboard/Plano-30d, bloco já aposentado no front —
--     defensivo: virou o capstone atlas-planejamento).
--
-- Finanças e Precificação CONTINUAM no /atlas como conteúdo puramente
-- editorial (blocos 1 e 2 do Dia 3, sem nenhum bloco `activity`), exatamente
-- como no /pulso. Por isso o Dia 3 mantém a numeração 1..5 e NÃO é renumerado.
--
-- Política de dados (mesma do BRL-352):
--   * Submissões dos removidos -> QUARENTENA em atlas.activity_submissions_archive
--     (sem FK para definitions, então sobrevive ao delete). reset_reason marca a
--     origem; reset_by = NULL (ação de migração, não de um admin).
--   * Snapshot das definitions removidas em quarantine.* antes do hard-delete.
--     Política: ~30 dias sem erro em prod -> drop.
--   * Único bloco renumerado: Dia 1 · b5 (Liderança) -> b4, porque o b4 (JTBD)
--     saiu. Reescreve o slug (d1-b5-* -> d1-b4-*) E a coluna bloco_id. A FK
--     atlas.activity_submissions.activity_key -> activity_definitions é
--     ON UPDATE CASCADE, então o rename do slug propaga sozinho para as
--     submissões; o bloco_id delas é sincronizado explicitamente no fim.
--
-- Ordem importa: apaga os removidos ANTES de renumerar, senão o rename
-- d1-b5 -> d1-b4 colidiria com o JTBD (d1-b4) ainda vivo.
--
-- Escopo: SOMENTE Atlas (atlas.*). Salus/Pulso fica intocado.
--
-- Idempotência: os deletes são no-op numa segunda execução (linhas já não
-- existem) e o rename usa o padrão 'd1-b5-%', que deixa de casar depois da
-- primeira passagem. O remap de unlocked_modules — que não tem chave própria —
-- fica atrás da flag `_atlas_pre.needs_remap`, capturada ANTES de qualquer
-- UPDATE.

begin;

create schema if not exists quarantine;

-- ── 0) Estado de entrada ────────────────────────────────────────────────────
-- 'd1-b5-matriz-maturidade' só existe enquanto a Liderança estiver no bloco 5,
-- ou seja, enquanto esta migração não rodou.
create temporary table _atlas_pre as
select exists (
  select 1 from atlas.activity_definitions
  where activity_key = 'd1-b5-matriz-maturidade'
) as needs_remap;

-- ── 1) Conjunto canônico dos activity_keys removidos ────────────────────────
create temporary table _atlas_removed (activity_key text primary key);
insert into _atlas_removed (activity_key)
select activity_key
from atlas.activity_definitions
where activity_key in (
        'd1-b2-cinco-porques',
        'd1-b3-cinco-forcas', 'd1-b3-okr',
        'd1-b4-jtbd', 'd1-b4-service-blueprint', 'd1-b4-conexao-jtbd-blueprint',
        'd1-b5-plano-sucessao',
        'd1-b6-pacto', 'd1-b6-manifesto', 'd1-b6-carta-futuro',
        'd3-b4-comportamentos-por-valor',
        'd3-b5-mapa-4-conversas', 'd3-b5-roteiro-conversa'
      )
   or activity_key like 'd3-b1-%'   -- Dia 3 · Finanças (bloco vira editorial)
   or activity_key like 'd3-b2-%'   -- Dia 3 · Precificação (idem)
   or activity_key like 'd3-b6-%';  -- Dia 3 · Síntese/Dashboard (já aposentado)

-- ── 2) Quarentena das submissões dos removidos ──────────────────────────────
insert into atlas.activity_submissions_archive
  (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
   created_at, reset_by, reset_reason)
select s.id, s.user_id, s.activity_key, s.day, s.bloco_id, s.input, s.output,
       s.model, s.created_at, null,
       'Paridade Atlas↔Pulso · atividade/bloco removido do /atlas (hard-delete)'
from atlas.activity_submissions s
where s.activity_key in (select activity_key from _atlas_removed);

delete from atlas.activity_submissions s
where s.activity_key in (select activity_key from _atlas_removed);

-- ── 3) Snapshot + hard-delete das definitions removidas ─────────────────────
create table if not exists quarantine._atlas_activity_definitions_20260824
  (like atlas.activity_definitions including defaults);

insert into quarantine._atlas_activity_definitions_20260824
select d.*
from atlas.activity_definitions d
where d.activity_key in (select activity_key from _atlas_removed);

comment on table quarantine._atlas_activity_definitions_20260824 is
  'Paridade Atlas↔Pulso (24/08/2026): definitions removidas do /atlas para igualar a estrutura do /pulso. Submissões correspondentes em atlas.activity_submissions_archive (reset_reason "Paridade Atlas↔Pulso"). Política: ~30 dias sem erro em prod -> drop definitivo.';

delete from atlas.activity_definitions d
where d.activity_key in (select activity_key from _atlas_removed);

-- ── 4) Renumeração do Dia 1 · Liderança: b5 -> b4 ───────────────────────────
-- O alvo (d1-b4-*) foi liberado no passo 3 pelo delete do JTBD.
-- CASCADE propaga o rename de activity_key para atlas.activity_submissions.
update atlas.activity_definitions
   set activity_key = replace(activity_key, 'd1-b5-', 'd1-b4-'), bloco_id = 4
 where activity_key like 'd1-b5-%';

-- Sincroniza o bloco_id das submissões renomeadas (o CASCADE só ajusta o
-- activity_key). Restrito ao prefixo que acabou de mudar: um sync genérico
-- (join por activity_key contra as definitions) arrastaria junto as linhas
-- sentinela — `atlas-bloco-output`, `atlas-dia-output`, `atlas-planejamento`
-- têm definition em (day 0, bloco 0), e as submissões delas carregam o day/
-- bloco REAL do documento. O sync largo zeraria esse bloco_id e o CTA do doc
-- por bloco pararia de encontrar o que já foi gerado.
update atlas.activity_submissions
   set bloco_id = 4
 where activity_key like 'd1-b4-%'
   and day = 1
   and bloco_id is distinct from 4;

-- ── 5) Compacta order_in_block (1..N por bloco) ─────────────────────────────
-- Fecha os buracos deixados pelos removidos (ex.: Dia 1 · Bloco 3 ficou só com
-- o BMC, que estava na ordem 2 -> vira 1). Só as linhas fora de posição são
-- tocadas, e cada alvo é vago, então não colide com
-- uq_atlas_activity_definitions_position.
with ranked as (
  select activity_key,
         row_number() over (partition by day, bloco_id order by order_in_block) as rn
  from atlas.activity_definitions
  where day in (1, 3)
)
update atlas.activity_definitions d
   set order_in_block = r.rn
  from ranked r
 where r.activity_key = d.activity_key
   and d.order_in_block <> r.rn;

-- ── 6) Documentos consolidados de bloco (atlas-bloco-output) ────────────────
-- Defensivo: o doc por bloco foi aposentado em favor do atlas-dia-output, mas
-- linhas antigas podem existir. Remove as dos blocos apagados; remapeia a do
-- Dia 1 · Bloco 5 para o 4, na mesma ordem do rename acima.
--
-- O passo inteiro fica atrás de `needs_remap`: estas linhas não têm slug
-- próprio (activity_key fixo + day/bloco_id), então uma reexecução apagaria
-- justamente a Liderança que a primeira passagem acabou de mover para o
-- bloco 4.
insert into atlas.activity_submissions_archive
  (submission_id, user_id, activity_key, day, bloco_id, input, output, model,
   created_at, reset_by, reset_reason)
select s.id, s.user_id, s.activity_key, s.day, s.bloco_id, s.input, s.output,
       s.model, s.created_at, null,
       'Paridade Atlas↔Pulso · doc de bloco removido do /atlas (hard-delete)'
from atlas.activity_submissions s
where s.activity_key = 'atlas-bloco-output'
  and ((s.day = 1 and s.bloco_id in (4, 6)) or (s.day = 3 and s.bloco_id in (1, 2, 6)))
  and (select needs_remap from _atlas_pre);

delete from atlas.activity_submissions s
where s.activity_key = 'atlas-bloco-output'
  and ((s.day = 1 and s.bloco_id in (4, 6)) or (s.day = 3 and s.bloco_id in (1, 2, 6)))
  and (select needs_remap from _atlas_pre);

update atlas.activity_submissions
   set bloco_id = 4
 where activity_key = 'atlas-bloco-output' and day = 1 and bloco_id = 5
   and (select needs_remap from _atlas_pre);

-- ── 7) Posições lineares de unlock (atlas.program_state) ────────────────────
-- program_state é uma linha SINGLETON: unlocked_modules é a lista global de
-- posições liberadas pelo admin. A posição é linear e derivada de
-- `modules.length` por dia (ver src/data/atlas/unlock-utils.ts), então o corte
-- do Dia 1 (7 -> 4 módulos) desloca tudo que vem depois:
--
--   Dia 1  1,2,3 -> 1,2,3   (Tempo, Diagnóstico, Estratégia)
--          5     -> 4       (Liderança)
--          4,6,7 -> saem    (JTBD, Gatilhos, Síntese)
--   Dia 2  8..11 -> 5..8    (-3)
--   Dia 3  12..16 -> 9..13  (-3)
--
-- Sem o remap, um módulo liberado antes do deploy passaria a apontar para
-- outro bloco (ou para posição inexistente) para TODOS os alunos de uma vez.
update atlas.program_state ps
   set unlocked_modules = (
     select coalesce(array_agg(distinct mapped order by mapped), '{}'::integer[])
     from (
       select case
                when p in (1, 2, 3) then p
                when p = 5          then 4
                when p between 8 and 16 then p - 3
                else null                      -- 4, 6, 7: blocos que saíram
              end as mapped
       from unnest(ps.unlocked_modules) as p
     ) t
     where mapped is not null
   )
 where (select needs_remap from _atlas_pre);

drop table _atlas_removed;
drop table _atlas_pre;

commit;
