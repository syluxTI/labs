create or replace function entregaveis.salvar_organograma(p jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'entregaveis', 'shared', 'public', 'pg_temp'
as $$
declare
  v_user uuid := auth.uid();
  v_id   uuid;
  v_ident     jsonb := coalesce(p -> 'ident', '{}'::jsonb);
  v_porque    jsonb := coalesce(p -> 'porque', '{}'::jsonb);
  v_lgpd      jsonb := coalesce(p -> 'lgpd', '{}'::jsonb);
  v_validacao jsonb := coalesce(p -> 'validacao', '{}'::jsonb);
  v_org       jsonb := case when jsonb_typeof(p -> 'org') = 'object' then p -> 'org' else '{}'::jsonb end;
begin
  if v_user is null then raise exception 'Sem sessao'; end if;

  insert into entregaveis.organograma as og (
    user_id, company_id, empresa, responsavel, cidade,
    data_elaboracao, proxima_revisao,
    porque_decide, porque_duvidas, atividades,
    lgpd_guarda, lgpd_acesso,
    validacao_data, validacao_participantes, validacao_ajustes, validacao_publicacao,
    tela
  ) values (
    v_user, entregaveis.minha_empresa(),
    entregaveis.txt(v_ident, 'empresa'), entregaveis.txt(v_ident, 'resp'),
    entregaveis.txt(v_ident, 'cidade'),
    entregaveis.dt(v_ident ->> 'data'), entregaveis.dt(v_ident ->> 'revisao'),
    entregaveis.txt(v_porque, 'decide'), entregaveis.txt(v_porque, 'duvidas'),
    coalesce(p ->> 'atividades', ''),
    entregaveis.txt(v_lgpd, 'guarda'), entregaveis.txt(v_lgpd, 'acesso'),
    entregaveis.dt(v_validacao ->> 'data'),
    entregaveis.txt(v_validacao, 'participantes'),
    entregaveis.txt(v_validacao, 'ajustes'),
    entregaveis.txt(v_validacao, 'publicacao'),
    v_org - 'nodes'
  )
  on conflict (user_id) do update set
    empresa = excluded.empresa, responsavel = excluded.responsavel,
    cidade = excluded.cidade,
    data_elaboracao = excluded.data_elaboracao,
    proxima_revisao = excluded.proxima_revisao,
    porque_decide = excluded.porque_decide,
    porque_duvidas = excluded.porque_duvidas,
    atividades = excluded.atividades,
    lgpd_guarda = excluded.lgpd_guarda, lgpd_acesso = excluded.lgpd_acesso,
    validacao_data = excluded.validacao_data,
    validacao_participantes = excluded.validacao_participantes,
    validacao_ajustes = excluded.validacao_ajustes,
    validacao_publicacao = excluded.validacao_publicacao,
    tela = excluded.tela,
    company_id = coalesce(og.company_id, excluded.company_id)
  returning id into v_id;

  delete from entregaveis.organograma_marcacoes where organograma_id = v_id;
  insert into entregaveis.organograma_marcacoes (organograma_id, grupo, chave)
  select distinct v_id, g.grupo::entregaveis.org_grupo, chave
    from (values
      ('etica', coalesce(p -> 'etica', '[]'::jsonb)),
      ('lgpd', coalesce(v_lgpd -> 'cuidados', '[]'::jsonb)),
      ('checklist', coalesce(p -> 'checklist', '[]'::jsonb))
    ) as g(grupo, itens)
    cross join lateral jsonb_array_elements_text(g.itens) as chave
   where chave <> '';

  delete from entregaveis.organograma_areas where organograma_id = v_id;
  insert into entregaveis.organograma_areas (
    organograma_id, ordem, area, funcao, responsavel, reporta_a, acumula, observacao
  )
  select v_id, (idx - 1),
         entregaveis.txt(item, 'area'), entregaveis.txt(item, 'funcao'),
         entregaveis.txt(item, 'resp'), entregaveis.txt(item, 'reporta'),
         entregaveis.txt(item, 'acumula'), entregaveis.txt(item, 'obs')
    from jsonb_array_elements(coalesce(p -> 'areas', '[]'::jsonb))
         with ordinality as e(item, idx);

  delete from entregaveis.organograma_pessoas where organograma_id = v_id;
  insert into entregaveis.organograma_pessoas (
    organograma_id, ordem, nome, funcao, area, lider
  )
  select v_id, (idx - 1),
         entregaveis.txt(item, 'nome'), entregaveis.txt(item, 'funcao'),
         entregaveis.txt(item, 'area'), entregaveis.txt(item, 'lider')
    from jsonb_array_elements(coalesce(p -> 'equipe', '[]'::jsonb))
         with ordinality as e(item, idx);

  delete from entregaveis.organograma_nos where organograma_id = v_id;
  insert into entregaveis.organograma_nos (
    organograma_id, no_id, parent_no_id, kind, titulo, sub, responsavel, funcoes, equipe, x, y
  )
  select v_id,
         coalesce(item ->> 'id', 'n' || idx),
         nullif(entregaveis.txt(item, 'parent'), ''),
         case
           when entregaveis.txt(item, 'kind') in ('dir', 'area', 'ext')
             then entregaveis.txt(item, 'kind')::entregaveis.org_no_kind
           else 'area'::entregaveis.org_no_kind
         end,
         entregaveis.txt(item, 'title'), entregaveis.txt(item, 'sub'),
         entregaveis.txt(item, 'resp'),
         (
           select coalesce(array_agg(f.valor #>> '{}' order by f.i), '{}'::text[])
             from jsonb_array_elements(coalesce(item -> 'funcs', '[]'::jsonb))
                  with ordinality as f(valor, i)
         ),
         entregaveis.txt(item, 'team'),
         entregaveis.num(item ->> 'x'), entregaveis.num(item ->> 'y')
    from jsonb_array_elements(coalesce(v_org -> 'nodes', '[]'::jsonb))
         with ordinality as e(item, idx);

  return v_id;
end;
$$;

create or replace function entregaveis.ler_organograma(p_user uuid default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'entregaveis', 'shared', 'public', 'pg_temp'
as $$
declare
  v_alvo uuid := coalesce(p_user, auth.uid());
  r      entregaveis.organograma;
begin
  if v_alvo is null then return null; end if;
  if v_alvo <> auth.uid() and not entregaveis.pode_ver_tudo() then
    raise exception 'Sem permissao para ler o organograma de outra pessoa';
  end if;

  select * into r from entregaveis.organograma where user_id = v_alvo;
  if r.id is null then return null; end if;

  return jsonb_build_object(
    'ident', jsonb_build_object(
      'empresa', r.empresa, 'resp', r.responsavel, 'cidade', r.cidade,
      'data', coalesce(r.data_elaboracao::text, ''),
      'revisao', coalesce(r.proxima_revisao::text, '')
    ),
    'porque', jsonb_build_object('decide', r.porque_decide, 'duvidas', r.porque_duvidas),
    'etica', (
      select coalesce(jsonb_agg(mc.chave order by entregaveis.num(mc.chave) nulls last, mc.chave), '[]'::jsonb)
        from entregaveis.organograma_marcacoes mc
       where mc.organograma_id = r.id and mc.grupo = 'etica'
    ),
    'atividades', r.atividades,
    'areas', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'area', ar.area, 'funcao', ar.funcao, 'resp', ar.responsavel,
               'reporta', ar.reporta_a, 'acumula', ar.acumula, 'obs', ar.observacao
             ) order by ar.ordem), '[]'::jsonb)
        from entregaveis.organograma_areas ar where ar.organograma_id = r.id
    ),
    'equipe', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'nome', ps.nome, 'funcao', ps.funcao, 'area', ps.area, 'lider', ps.lider
             ) order by ps.ordem), '[]'::jsonb)
        from entregaveis.organograma_pessoas ps where ps.organograma_id = r.id
    ),
    'lgpd', jsonb_build_object(
      'cuidados', (
        select coalesce(jsonb_agg(mc.chave order by entregaveis.num(mc.chave) nulls last, mc.chave), '[]'::jsonb)
          from entregaveis.organograma_marcacoes mc
         where mc.organograma_id = r.id and mc.grupo = 'lgpd'
      ),
      'guarda', r.lgpd_guarda,
      'acesso', r.lgpd_acesso
    ),
    'validacao', jsonb_build_object(
      'data', coalesce(r.validacao_data::text, ''),
      'participantes', r.validacao_participantes,
      'ajustes', r.validacao_ajustes,
      'publicacao', r.validacao_publicacao
    ),
    'checklist', (
      select coalesce(jsonb_agg(mc.chave order by entregaveis.num(mc.chave) nulls last, mc.chave), '[]'::jsonb)
        from entregaveis.organograma_marcacoes mc
       where mc.organograma_id = r.id and mc.grupo = 'checklist'
    ),
    'org', (
      select case when count(*) = 0 then null::jsonb else
               jsonb_build_object('zoom', '{}'::jsonb, 'labels', '{}'::jsonb, 'text', '{}'::jsonb)
               || coalesce(r.tela, '{}'::jsonb)
               || jsonb_build_object('nodes', jsonb_agg(jsonb_build_object(
                    'id', n.no_id, 'parent', n.parent_no_id, 'kind', n.kind::text,
                    'title', n.titulo, 'sub', n.sub, 'resp', n.responsavel,
                    'funcs', to_jsonb(n.funcoes), 'team', n.equipe,
                    'x', n.x, 'y', n.y
                  ) order by n.no_id))
             end
        from entregaveis.organograma_nos n where n.organograma_id = r.id
    )
  );
end;
$$;

create or replace function entregaveis.salvar_demonstracoes(p jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'entregaveis', 'shared', 'public', 'pg_temp'
as $$
declare
  v_user uuid := auth.uid();
  v_id   uuid;
  v_ident   jsonb := coalesce(p -> 'id', '{}'::jsonb);
  v_caso    jsonb := coalesce(p -> 'caso', '{}'::jsonb);
  v_enviado jsonb := coalesce(p -> 'enviado', '{}'::jsonb);
  v_v0      jsonb := coalesce(p -> 'v' -> 0, '{}'::jsonb);
  v_v1      jsonb := coalesce(p -> 'v' -> 1, '{}'::jsonb);
  v_o       jsonb := coalesce(p -> 'o', '{}'::jsonb);
begin
  if v_user is null then raise exception 'Sem sessao'; end if;

  insert into entregaveis.demonstracoes as df (
    user_id, company_id, matricula, turma, professor,
    empresa, setor, ano0, ano1, submissao, enviado_em, contador
  ) values (
    v_user, entregaveis.minha_empresa(),
    entregaveis.txt(v_ident, 'matricula'), entregaveis.txt(v_ident, 'turma'),
    entregaveis.txt(v_ident, 'prof'),
    entregaveis.txt(v_caso, 'empresa'), entregaveis.txt(v_caso, 'setor'),
    entregaveis.txt(v_caso, 'ano0'), entregaveis.txt(v_caso, 'ano1'),
    case
      when (p ->> 'sid') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (p ->> 'sid')::uuid
    end,
    case
      when (v_enviado ->> 'em') ~ '^\d{4}-\d{2}-\d{2}'
        then (v_enviado ->> 'em')::timestamptz
    end,
    coalesce(entregaveis.num(p ->> 'cnt')::integer, 0)
  )
  on conflict (user_id) do update set
    matricula = excluded.matricula, turma = excluded.turma,
    professor = excluded.professor,
    empresa = excluded.empresa, setor = excluded.setor,
    ano0 = excluded.ano0, ano1 = excluded.ano1,
    submissao = excluded.submissao, enviado_em = excluded.enviado_em,
    contador = excluded.contador,
    company_id = coalesce(df.company_id, excluded.company_id)
  returning id into v_id;

  delete from entregaveis.demonstracoes_contas where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_contas (
    demonstracao_id, conta_key, ordem, grupo, codigo, nome, categoria,
    credora, customizada, valor_ano0, valor_ano1
  )
  select v_id,
         coalesce(item ->> 'id', 'c' || idx),
         (idx - 1),
         entregaveis.txt(item, 'grp')::entregaveis.df_grupo,
         entregaveis.txt(item, 'cod'), entregaveis.txt(item, 'nome'),
         entregaveis.txt(item, 'cat'),
         coalesce(nullif(item ->> 'ret', '')::boolean, false),
         coalesce(nullif(item ->> 'custom', '')::boolean, false),
         coalesce(item -> 'v' ->> 0, ''), coalesce(item -> 'v' ->> 1, '')
    from jsonb_array_elements(coalesce(p -> 'contas', '[]'::jsonb))
         with ordinality as e(item, idx)
   where entregaveis.txt(item, 'grp') in ('AC', 'ANC', 'PC', 'PNC', 'PL');

  delete from entregaveis.demonstracoes_dre where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_dre (demonstracao_id, conta_key, ano0, ano1, orcado)
  select v_id, k.chave,
         coalesce(v_v0 ->> k.chave, ''),
         coalesce(v_v1 ->> k.chave, ''),
         coalesce(v_o ->> k.chave, '')
    from (values
      ('rb'), ('ded'), ('cmv'), ('dv'), ('da'),
      ('outras'), ('depr'), ('recfin'), ('despfin'), ('ir')
    ) as k(chave);

  delete from entregaveis.demonstracoes_respostas where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_respostas (demonstracao_id, campo, secao, resposta)
  select v_id, chave, split_part(chave, '-', 1), coalesce(valor #>> '{}', '')
    from jsonb_each(coalesce(p -> 'a', '{}'::jsonb)) as m(chave, valor);

  delete from entregaveis.demonstracoes_textos where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_textos (demonstracao_id, chave, conteudo)
  select v_id, chave, coalesce(valor #>> '{}', '')
    from jsonb_each(coalesce(p -> 'txt', '{}'::jsonb)) as m(chave, valor);

  delete from entregaveis.demonstracoes_etapas where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_etapas (demonstracao_id, etapa)
  select distinct v_id, etapa
    from jsonb_array_elements_text(coalesce(p -> 'seen', '[]'::jsonb)) as etapa
   where etapa <> '';

  return v_id;
end;
$$;

create or replace function entregaveis.ler_demonstracoes(p_user uuid default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'entregaveis', 'shared', 'public', 'pg_temp'
as $$
declare
  v_alvo uuid := coalesce(p_user, auth.uid());
  r      entregaveis.demonstracoes;
begin
  if v_alvo is null then return null; end if;
  if v_alvo <> auth.uid() and not entregaveis.pode_ver_tudo() then
    raise exception 'Sem permissao para ler as demonstracoes de outra pessoa';
  end if;

  select * into r from entregaveis.demonstracoes where user_id = v_alvo;
  if r.id is null then return null; end if;

  return jsonb_build_object(
    'id', jsonb_build_object(
      'aluno', '', 'matricula', r.matricula, 'turma', r.turma, 'prof', r.professor
    ),
    'caso', jsonb_build_object(
      'empresa', r.empresa, 'setor', r.setor, 'ano0', r.ano0, 'ano1', r.ano1
    ),
    'a', (
      select coalesce(jsonb_object_agg(rp.campo, rp.resposta), '{}'::jsonb)
        from entregaveis.demonstracoes_respostas rp where rp.demonstracao_id = r.id
    ),
    'txt', (
      jsonb_build_object(
        'bp', '', 'dre', '', 'liq', '', 'end', '', 'rent', '', 'cic', '',
        'cg', '', 'dfc', '', 'orc', '', 'diag', '', 'rec', ''
      )
      || (
        select coalesce(jsonb_object_agg(tx.chave, tx.conteudo), '{}'::jsonb)
          from entregaveis.demonstracoes_textos tx where tx.demonstracao_id = r.id
      )
    ),
    'contas', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', ct.conta_key, 'grp', ct.grupo::text, 'cod', ct.codigo,
               'nome', ct.nome, 'cat', ct.categoria, 'ret', ct.credora,
               'custom', ct.customizada,
               'v', jsonb_build_array(ct.valor_ano0, ct.valor_ano1)
             ) order by ct.ordem), '[]'::jsonb)
        from entregaveis.demonstracoes_contas ct where ct.demonstracao_id = r.id
    ),
    'v', jsonb_build_array(
      (
        select coalesce(jsonb_object_agg(dr.conta_key, dr.ano0), '{}'::jsonb)
          from entregaveis.demonstracoes_dre dr where dr.demonstracao_id = r.id
      ),
      (
        select coalesce(jsonb_object_agg(dr.conta_key, dr.ano1), '{}'::jsonb)
          from entregaveis.demonstracoes_dre dr where dr.demonstracao_id = r.id
      )
    ),
    'o', (
      select coalesce(jsonb_object_agg(dr.conta_key, dr.orcado), '{}'::jsonb)
        from entregaveis.demonstracoes_dre dr where dr.demonstracao_id = r.id
    ),
    'seen', (
      select coalesce(jsonb_agg(et.etapa order by et.etapa), '[]'::jsonb)
        from entregaveis.demonstracoes_etapas et where et.demonstracao_id = r.id
    ),
    'sid', r.submissao,
    'enviado', case
      when r.enviado_em is null then null::jsonb
      else jsonb_build_object('id', r.submissao, 'em', r.enviado_em)
    end,
    'cnt', r.contador
  );
end;
$$;

grant execute on function entregaveis.salvar_organograma(jsonb) to authenticated;
grant execute on function entregaveis.ler_organograma(uuid) to authenticated;
grant execute on function entregaveis.salvar_demonstracoes(jsonb) to authenticated;
grant execute on function entregaveis.ler_demonstracoes(uuid) to authenticated;
