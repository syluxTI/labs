do $$
declare
  t text;
begin
  foreach t in array array[
    'plano_estrategico', 'plano_swot', 'plano_objetivos', 'plano_metas',
    'plano_pendencias', 'plano_acoes', 'plano_meses',
    'organograma', 'organograma_marcacoes', 'organograma_areas',
    'organograma_pessoas', 'organograma_nos',
    'demonstracoes', 'demonstracoes_contas', 'demonstracoes_dre',
    'demonstracoes_respostas', 'demonstracoes_textos', 'demonstracoes_etapas'
  ] loop
    execute format('alter table entregaveis.%I enable row level security', t);
    execute format('revoke all on entregaveis.%I from authenticated', t);
    execute format('grant select on entregaveis.%I to authenticated', t);
  end loop;
end $$;

drop policy if exists entregaveis_plano_sel on entregaveis.plano_estrategico;
create policy entregaveis_plano_sel on entregaveis.plano_estrategico
  for select to authenticated
  using (user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()));

drop policy if exists entregaveis_org_sel on entregaveis.organograma;
create policy entregaveis_org_sel on entregaveis.organograma
  for select to authenticated
  using (user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()));

drop policy if exists entregaveis_df_sel on entregaveis.demonstracoes;
create policy entregaveis_df_sel on entregaveis.demonstracoes
  for select to authenticated
  using (user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()));

do $$
declare
  alvo record;
begin
  for alvo in
    select * from (values
      ('plano_swot', 'plano_id', 'plano_estrategico'),
      ('plano_objetivos', 'plano_id', 'plano_estrategico'),
      ('plano_metas', 'plano_id', 'plano_estrategico'),
      ('plano_pendencias', 'plano_id', 'plano_estrategico'),
      ('plano_acoes', 'plano_id', 'plano_estrategico'),
      ('plano_meses', 'plano_id', 'plano_estrategico'),
      ('organograma_marcacoes', 'organograma_id', 'organograma'),
      ('organograma_areas', 'organograma_id', 'organograma'),
      ('organograma_pessoas', 'organograma_id', 'organograma'),
      ('organograma_nos', 'organograma_id', 'organograma'),
      ('demonstracoes_contas', 'demonstracao_id', 'demonstracoes'),
      ('demonstracoes_dre', 'demonstracao_id', 'demonstracoes'),
      ('demonstracoes_respostas', 'demonstracao_id', 'demonstracoes'),
      ('demonstracoes_textos', 'demonstracao_id', 'demonstracoes'),
      ('demonstracoes_etapas', 'demonstracao_id', 'demonstracoes')
    ) as v(filha, coluna, pai)
  loop
    execute format(
      'drop policy if exists %I on entregaveis.%I',
      'entregaveis_' || alvo.filha || '_sel', alvo.filha
    );
    execute format(
      'create policy %I on entregaveis.%I for select to authenticated using (exists (select 1 from entregaveis.%I p where p.id = %I.%I and (p.user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()))))',
      'entregaveis_' || alvo.filha || '_sel', alvo.filha, alvo.pai, alvo.filha, alvo.coluna
    );
  end loop;
end $$;

comment on schema entregaveis is
  'Entregaveis da Academia em modelo relacional. Leitura por RLS (a propria linha, ou staff interno); ESCRITA somente pelas funcoes salvar_* (security definer), por isso nao existe policy de insert/update/delete.';

-- ===========================================================================
-- Helpers de conversao
-- ===========================================================================

create or replace function entregaveis.num(p text)
 returns numeric
 language plpgsql
 immutable
as $$
declare
  limpo text;
begin
  if p is null then return null; end if;
  limpo := regexp_replace(replace(trim(p), ',', '.'), '[^0-9.\-]', '', 'g');
  if limpo = '' or limpo = '-' or limpo = '.' then return null; end if;
  return limpo::numeric;
exception when others then
  return null;
end;
$$;

create or replace function entregaveis.dt(p text)
 returns date
 language plpgsql
 immutable
as $$
begin
  if p is null or trim(p) = '' then return null; end if;
  return p::date;
exception when others then
  return null;
end;
$$;

create or replace function entregaveis.txt(p jsonb, chave text)
 returns text
 language sql
 immutable
as $$
  select coalesce(p ->> chave, '');
$$;

-- ===========================================================================
-- Plano Estrategico
-- ===========================================================================

create or replace function entregaveis.salvar_plano_estrategico(p jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'entregaveis', 'shared', 'public', 'pg_temp'
as $$
declare
  v_user uuid := auth.uid();
  v_id   uuid;
  v_empresa jsonb := coalesce(p -> 'empresa', '{}'::jsonb);
  v_base    jsonb := coalesce(p -> 'base', '{}'::jsonb);
  v_cruz    jsonb := coalesce(p -> 'cruz', '{}'::jsonb);
  v_tempo   jsonb := coalesce(p -> 'tempo', '{}'::jsonb);
  v_top     jsonb := coalesce(v_tempo -> 'top', '[]'::jsonb);
begin
  if v_user is null then raise exception 'Sem sessao'; end if;

  insert into entregaveis.plano_estrategico as pe (
    user_id, company_id, empresa_nome, responsavel, setor, faixa, maturidade, equipe, inicio,
    base_fat, base_custos, base_vendas, base_novos, base_mkt, base_caixa,
    cruz_fo, cruz_wo, cruz_ft, cruz_wt,
    tempo_est, tempo_tat, tempo_op, tempo_meta_est, tempo_bloco,
    prioridade_1, prioridade_2, prioridade_3
  ) values (
    v_user, entregaveis.minha_empresa(),
    entregaveis.txt(v_empresa, 'nome'), entregaveis.txt(v_empresa, 'resp'),
    entregaveis.txt(v_empresa, 'setor'), entregaveis.txt(v_empresa, 'faixa'),
    nullif(entregaveis.txt(v_empresa, 'maturidade'), '')::entregaveis.maturidade,
    entregaveis.num(v_empresa ->> 'equipe')::integer,
    entregaveis.txt(v_empresa, 'inicio'),
    entregaveis.num(v_base ->> 'fat'), entregaveis.num(v_base ->> 'custos'),
    entregaveis.num(v_base ->> 'vendas'), entregaveis.num(v_base ->> 'novos'),
    entregaveis.num(v_base ->> 'mkt'), entregaveis.num(v_base ->> 'caixa'),
    entregaveis.txt(v_cruz, 'fo'), entregaveis.txt(v_cruz, 'wo'),
    entregaveis.txt(v_cruz, 'ft'), entregaveis.txt(v_cruz, 'wt'),
    entregaveis.num(v_tempo ->> 'est'), entregaveis.num(v_tempo ->> 'tat'),
    entregaveis.num(v_tempo ->> 'op'), entregaveis.num(v_tempo ->> 'metaEst'),
    entregaveis.txt(v_tempo, 'bloco'),
    coalesce(v_top ->> 0, ''), coalesce(v_top ->> 1, ''), coalesce(v_top ->> 2, '')
  )
  on conflict (user_id) do update set
    empresa_nome = excluded.empresa_nome, responsavel = excluded.responsavel,
    setor = excluded.setor, faixa = excluded.faixa, maturidade = excluded.maturidade,
    equipe = excluded.equipe, inicio = excluded.inicio,
    base_fat = excluded.base_fat, base_custos = excluded.base_custos,
    base_vendas = excluded.base_vendas, base_novos = excluded.base_novos,
    base_mkt = excluded.base_mkt, base_caixa = excluded.base_caixa,
    cruz_fo = excluded.cruz_fo, cruz_wo = excluded.cruz_wo,
    cruz_ft = excluded.cruz_ft, cruz_wt = excluded.cruz_wt,
    tempo_est = excluded.tempo_est, tempo_tat = excluded.tempo_tat,
    tempo_op = excluded.tempo_op, tempo_meta_est = excluded.tempo_meta_est,
    tempo_bloco = excluded.tempo_bloco,
    prioridade_1 = excluded.prioridade_1, prioridade_2 = excluded.prioridade_2,
    prioridade_3 = excluded.prioridade_3,
    company_id = coalesce(pe.company_id, excluded.company_id)
  returning id into v_id;

  delete from entregaveis.plano_swot where plano_id = v_id;
  insert into entregaveis.plano_swot (plano_id, quadrante, texto, ordem)
  select v_id, q.quad::entregaveis.swot_quadrante, item ->> 't', (idx - 1)
    from (values ('F'), ('W'), ('O'), ('T')) as q(quad)
    cross join lateral jsonb_array_elements(
      coalesce(p -> 'swot' -> q.quad, '[]'::jsonb)
    ) with ordinality as e(item, idx)
   where coalesce(item ->> 't', '') <> '';

  delete from entregaveis.plano_objetivos where plano_id = v_id;
  insert into entregaveis.plano_objetivos (plano_id, chave, ordem, titulo, porque, origem, kpi)
  select v_id,
         coalesce(item ->> 'id', 'o' || idx),
         (idx - 1),
         entregaveis.txt(item, 'titulo'),
         entregaveis.txt(item, 'porque'),
         nullif(entregaveis.txt(item, 'origem'), '')::entregaveis.plano_origem,
         nullif(entregaveis.txt(item, 'kpi'), '')::entregaveis.plano_kpi
    from jsonb_array_elements(coalesce(p -> 'objetivos', '[]'::jsonb))
         with ordinality as e(item, idx);

  delete from entregaveis.plano_metas where plano_id = v_id;
  insert into entregaveis.plano_metas (plano_id, kpi, valor)
  select v_id, chave::entregaveis.plano_kpi, entregaveis.num(valor #>> '{}')
    from jsonb_each(coalesce(p -> 'metas', '{}'::jsonb)) as m(chave, valor)
   where chave in ('fat', 'margem', 'ticket', 'novos', 'cac', 'caixa')
     and entregaveis.num(valor #>> '{}') is not null;

  delete from entregaveis.plano_pendencias where plano_id = v_id;
  insert into entregaveis.plano_pendencias (plano_id, chave, ordem, texto, classificacao, feito)
  select v_id,
         coalesce(item ->> 'id', 'p' || idx),
         (idx - 1),
         entregaveis.txt(item, 't'),
         nullif(entregaveis.txt(item, 'c'), '')::entregaveis.plano_prioridade,
         coalesce((item ->> 'ok')::boolean, false)
    from jsonb_array_elements(coalesce(v_tempo -> 'pend', '[]'::jsonb))
         with ordinality as e(item, idx);

  delete from entregaveis.plano_acoes where plano_id = v_id;
  insert into entregaveis.plano_acoes (
    plano_id, chave, ordem, o_que, objetivo_chave, quem, quando, onde, como, quanto, status
  )
  select v_id,
         coalesce(item ->> 'id', 'a' || idx),
         (idx - 1),
         entregaveis.txt(item, 'what'),
         nullif(entregaveis.txt(item, 'obj'), ''),
         entregaveis.txt(item, 'who'),
         entregaveis.dt(item ->> 'when'),
         entregaveis.txt(item, 'where'),
         entregaveis.txt(item, 'how'),
         entregaveis.num(item ->> 'cost'),
         case
           when entregaveis.txt(item, 'status') in ('A fazer', 'Em andamento', 'Concluída')
             then entregaveis.txt(item, 'status')
           else 'A fazer'
         end
    from jsonb_array_elements(coalesce(p -> 'acoes', '[]'::jsonb))
         with ordinality as e(item, idx);

  delete from entregaveis.plano_meses where plano_id = v_id;
  insert into entregaveis.plano_meses (
    plano_id, periodo, fat, custos, vendas, novos, mkt, caixa, avancou, travou, ajustes, nota
  )
  select v_id, chave,
         entregaveis.num(valor ->> 'fat'), entregaveis.num(valor ->> 'custos'),
         entregaveis.num(valor ->> 'vendas'), entregaveis.num(valor ->> 'novos'),
         entregaveis.num(valor ->> 'mkt'), entregaveis.num(valor ->> 'caixa'),
         entregaveis.txt(valor, 'avancou'), entregaveis.txt(valor, 'travou'),
         entregaveis.txt(valor, 'ajustes'), entregaveis.num(valor ->> 'nota')
    from jsonb_each(coalesce(p -> 'meses', '{}'::jsonb)) as m(chave, valor)
   where chave ~ '^\d{4}-\d{2}$';

  return v_id;
end;
$$;

create or replace function entregaveis.ler_plano_estrategico(p_user uuid default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
declare
  v_alvo uuid := coalesce(p_user, auth.uid());
  r      entregaveis.plano_estrategico;
begin
  if v_alvo is null then return null; end if;
  if v_alvo <> auth.uid() and not entregaveis.pode_ver_tudo() then
    raise exception 'Sem permissao para ler o plano de outra pessoa';
  end if;

  select * into r from entregaveis.plano_estrategico where user_id = v_alvo;
  if r.id is null then return null; end if;

  return jsonb_build_object(
    'v', 1,
    'updated', (extract(epoch from r.updated_at) * 1000)::bigint,
    'empresa', jsonb_build_object(
      'nome', r.empresa_nome, 'resp', r.responsavel, 'setor', r.setor,
      'faixa', r.faixa, 'maturidade', coalesce(r.maturidade::text, ''),
      'equipe', coalesce(r.equipe::text, ''), 'inicio', r.inicio
    ),
    'base', jsonb_build_object(
      'fat', coalesce(r.base_fat::text, ''), 'custos', coalesce(r.base_custos::text, ''),
      'vendas', coalesce(r.base_vendas::text, ''), 'novos', coalesce(r.base_novos::text, ''),
      'mkt', coalesce(r.base_mkt::text, ''), 'caixa', coalesce(r.base_caixa::text, '')
    ),
    'swot', (
      select coalesce(jsonb_object_agg(q.quad, itens), '{}'::jsonb)
        from (values ('F'), ('W'), ('O'), ('T')) as q(quad)
        cross join lateral (
          select coalesce(jsonb_agg(jsonb_build_object('t', s.texto) order by s.ordem), '[]'::jsonb) as itens
            from entregaveis.plano_swot s
           where s.plano_id = r.id and s.quadrante::text = q.quad
        ) as x
    ),
    'cruz', jsonb_build_object('fo', r.cruz_fo, 'wo', r.cruz_wo, 'ft', r.cruz_ft, 'wt', r.cruz_wt),
    'objetivos', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', o.chave, 'titulo', o.titulo, 'porque', o.porque,
               'origem', coalesce(o.origem::text, ''), 'kpi', coalesce(o.kpi::text, '')
             ) order by o.ordem), '[]'::jsonb)
        from entregaveis.plano_objetivos o where o.plano_id = r.id
    ),
    'metas', (
      select coalesce(jsonb_object_agg(m.kpi::text, coalesce(m.valor::text, '')), '{}'::jsonb)
        from entregaveis.plano_metas m where m.plano_id = r.id
    ),
    'tempo', jsonb_build_object(
      'est', coalesce(r.tempo_est::text, ''), 'tat', coalesce(r.tempo_tat::text, ''),
      'op', coalesce(r.tempo_op::text, ''), 'metaEst', coalesce(r.tempo_meta_est::text, ''),
      'bloco', r.tempo_bloco,
      'top', jsonb_build_array(r.prioridade_1, r.prioridade_2, r.prioridade_3),
      'pend', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', pd.chave, 't', pd.texto,
                 'c', coalesce(pd.classificacao::text, ''), 'ok', pd.feito
               ) order by pd.ordem), '[]'::jsonb)
          from entregaveis.plano_pendencias pd where pd.plano_id = r.id
      )
    ),
    'acoes', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', a.chave, 'what', a.o_que, 'obj', coalesce(a.objetivo_chave, ''),
               'who', a.quem, 'when', coalesce(a.quando::text, ''),
               'where', a.onde, 'how', a.como,
               'cost', coalesce(a.quanto::text, ''), 'status', a.status
             ) order by a.ordem), '[]'::jsonb)
        from entregaveis.plano_acoes a where a.plano_id = r.id
    ),
    'meses', (
      select coalesce(jsonb_object_agg(ms.periodo, jsonb_build_object(
               'fat', coalesce(ms.fat::text, ''), 'custos', coalesce(ms.custos::text, ''),
               'vendas', coalesce(ms.vendas::text, ''), 'novos', coalesce(ms.novos::text, ''),
               'mkt', coalesce(ms.mkt::text, ''), 'caixa', coalesce(ms.caixa::text, ''),
               'avancou', ms.avancou, 'travou', ms.travou, 'ajustes', ms.ajustes,
               'nota', coalesce(ms.nota::text, '')
             )), '{}'::jsonb)
        from entregaveis.plano_meses ms where ms.plano_id = r.id
    )
  );
end;
$$;

grant execute on function entregaveis.salvar_plano_estrategico(jsonb) to authenticated;
grant execute on function entregaveis.ler_plano_estrategico(uuid) to authenticated;
