-- Pulso (Salus) · Dia 3: restauração editorial de Finanças (bloco 1) e
-- Precificação (bloco 2) + renumeração de volta dos blocos sobreviventes.
--
-- Contexto: o BRL-352 (migração 20260722120000) removeu do /pulso os blocos
-- Finanças e Precificação e renumerou os sobreviventes para fechar o buraco:
--   Dia 3: b3 (Saúde) -> b1, b4 (Cultura) -> b2, b5 (Pessoas/MARCA) -> b3.
-- Os dois blocos voltaram ao programa como CONTEÚDO EDITORIAL — sem nenhum
-- bloco `activity`. O hard-delete das 40 definitions do BRL-352 NÃO é
-- revertido: d3-b1-* e d3-b2-* seguem apagadas (snapshot em
-- quarantine._salus_activity_definitions_brl352_20260722, submissões em
-- salus.activity_submissions_archive). Esta migração só desfaz a RENUMERAÇÃO
-- do Dia 3, para o catálogo voltar a casar com src/data/salus/program.ts:
--   Dia 3: b1 (Saúde) -> b3, b2 (Cultura) -> b4, b3 (Pessoas/MARCA) -> b5.
--
-- A renumeração do Dia 1 feita pelo BRL-352 (b5 Liderança -> b4) NÃO é tocada:
-- os blocos removidos do Dia 1 continuam fora do /pulso.
--
-- Ordem importa (espelha o BRL-352 ao contrário): renomeia do maior para o
-- menor, para cada bloco-alvo estar vago na hora do UPDATE — b3->b5 libera o
-- b3 que o b1->b3 vai ocupar. Sem isso, colide em
-- uq_salus_activity_definitions_position (day, bloco_id, order_in_block).
--
-- A FK salus.activity_submissions.activity_key -> activity_definitions é
-- ON UPDATE CASCADE, então o rename do slug propaga sozinho para as
-- submissões; o bloco_id delas é sincronizado explicitamente no fim.
--
-- Escopo: SOMENTE Salus/Pulso. Atlas (atlas.*) fica intocado — lá os blocos
-- Finanças/Precificação nunca saíram e a numeração 1..5 já está correta.
--
-- Idempotência: SIM, e por construção, não por acaso. Diferente do BRL-352
-- (que renomeava "para baixo", d3-b3-* -> d3-b1-*, e portanto não podia
-- recasar consigo mesmo), aqui os renames vão "para cima": um segundo
-- `like 'd3-b3-%'` pegaria a Saúde recém-renomeada e tentaria movê-la para o
-- b5, colidindo com Pessoas. Por isso NÃO usamos padrões de prefixo:
--   * as definitions são renumeradas por um mapa explícito old_key -> new_key
--     (na segunda execução nenhuma old_key existe -> 0 linhas);
--   * os remapeamentos que não têm chave própria (docs de bloco e as posições
--     de unlock) ficam atrás da flag `_d3_pre.needs_renumber`, capturada ANTES
--     de qualquer UPDATE.

begin;

-- ── 0) Estado de entrada ───────────────────────────────────────────────────
-- Capturado antes de qualquer UPDATE: 'd3-b1-sindrome' só existe enquanto a
-- Saúde ainda estiver no bloco 1, ou seja, enquanto esta migração não rodou.
create temporary table _d3_pre as
select exists (
  select 1 from salus.activity_definitions where activity_key = 'd3-b1-sindrome'
) as needs_renumber;

-- Mapa explícito da renumeração. Sem padrões 'd3-bN-%' justamente para que a
-- reexecução seja um no-op em vez de um segundo deslocamento.
create temporary table _d3_renumber (
  old_key   text primary key,
  new_key   text not null,
  new_bloco integer not null
);
insert into _d3_renumber (old_key, new_key, new_bloco) values
  -- Pessoas, Conversa + Feedback MARCA: b3 -> b5
  ('d3-b3-mito',                 'd3-b5-mito',                 5),
  ('d3-b3-marca-pratica',        'd3-b5-marca-pratica',        5),
  -- Cultura Organizacional: b2 -> b4
  ('d3-b2-diagnostico-cultura',  'd3-b4-diagnostico-cultura',  4),
  ('d3-b2-quatro-elementos',     'd3-b4-quatro-elementos',     4),
  ('d3-b2-rituais',              'd3-b4-rituais',              4),
  -- Saúde do Empresário + Mapa Família-Empresa: b1 -> b3
  ('d3-b1-sindrome',             'd3-b3-sindrome',             3),
  ('d3-b1-mapa-familia-empresa', 'd3-b3-mapa-familia-empresa', 3),
  ('d3-b1-sucessao',             'd3-b3-sucessao',             3),
  ('d3-b1-acordo-saude',         'd3-b3-acordo-saude',         3);

-- ── 1) Renumeração dos blocos do Dia 3 (slug + bloco_id) ───────────────────
-- Um UPDATE por bloco, do maior para o menor: b3->b5 libera o b3 antes de
-- b1->b3 tentar ocupá-lo.
update salus.activity_definitions d
   set activity_key = m.new_key, bloco_id = m.new_bloco
  from _d3_renumber m
 where m.old_key = d.activity_key and m.new_bloco = 5;

update salus.activity_definitions d
   set activity_key = m.new_key, bloco_id = m.new_bloco
  from _d3_renumber m
 where m.old_key = d.activity_key and m.new_bloco = 4;

update salus.activity_definitions d
   set activity_key = m.new_key, bloco_id = m.new_bloco
  from _d3_renumber m
 where m.old_key = d.activity_key and m.new_bloco = 3;

-- Sincroniza bloco_id das submissões (o CASCADE só ajusta activity_key).
update salus.activity_submissions s
   set bloco_id = d.bloco_id
  from salus.activity_definitions d
 where d.activity_key = s.activity_key
   and s.bloco_id is distinct from d.bloco_id;

-- ── 2) Documentos consolidados de bloco (salus-bloco-output) ───────────────
-- Estas linhas não têm slug próprio (activity_key fixo + day/bloco_id), então
-- dependem da flag para não deslocarem duas vezes. Mesma ordem (3->5 antes de
-- 1->3) para não colidir.
update salus.activity_submissions set bloco_id = 5
 where activity_key = 'salus-bloco-output' and day = 3 and bloco_id = 3
   and (select needs_renumber from _d3_pre);
update salus.activity_submissions set bloco_id = 4
 where activity_key = 'salus-bloco-output' and day = 3 and bloco_id = 2
   and (select needs_renumber from _d3_pre);
update salus.activity_submissions set bloco_id = 3
 where activity_key = 'salus-bloco-output' and day = 3 and bloco_id = 1
   and (select needs_renumber from _d3_pre);

-- ── 3) Posições lineares de unlock (salus.program_state) ───────────────────
-- O Dia 3 voltou de 3 para 5 módulos. Offset do Dia 3 = Dia 1 (4 módulos) +
-- Dia 2 (4 módulos) = 8, então as posições do Dia 3 saem de 9-11 para 9-13:
--   Saúde    pos  9 -> 11
--   Cultura  pos 10 -> 12
--   Pessoas  pos 11 -> 13
-- As posições 9 e 10 passam a ser Finanças e Precificação e ficam TRANCADAS
-- (não são inseridas aqui) — o admin libera pelo painel quando quiser.
-- Dias 1 e 2 (posições 1-8) não se movem.
update salus.program_state ps
   set unlocked_modules = (
     select coalesce(array_agg(distinct mapped order by mapped), '{}'::integer[])
     from (
       select case when p between 9 and 11 then p + 2 else p end as mapped
       from unnest(ps.unlocked_modules) as p
     ) t
   )
 where ps.unlocked_modules && array[9, 10, 11]
   and (select needs_renumber from _d3_pre);

drop table _d3_renumber;
drop table _d3_pre;

commit;
