create table if not exists entregaveis.demonstracoes_itens (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  conta_key       text not null,
  grupo           text not null,
  nome            text not null default '',
  ordem           int  not null default 0,
  primary key (demonstracao_id, conta_key),
  constraint demonstracoes_itens_conta_chk
    check (conta_key ~ '^custom_[A-Za-z]+_[0-9]{1,6}$'),
  constraint demonstracoes_itens_grupo_chk
    check (grupo in ('AC', 'ANC', 'PC', 'PNC', 'PL', 'dre', 'orc'))
);

create table if not exists entregaveis.demonstracoes_ocultas (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  grupo           text not null,
  conta_key       text not null,
  primary key (demonstracao_id, grupo, conta_key),
  constraint demonstracoes_ocultas_grupo_chk
    check (grupo in ('AC', 'ANC', 'PC', 'PNC', 'PL', 'dre', 'orc'))
);

alter table entregaveis.demonstracoes_itens enable row level security;
alter table entregaveis.demonstracoes_ocultas enable row level security;
revoke all on entregaveis.demonstracoes_itens from authenticated;
revoke all on entregaveis.demonstracoes_ocultas from authenticated;
grant select on entregaveis.demonstracoes_itens to authenticated;
grant select on entregaveis.demonstracoes_ocultas to authenticated;

drop policy if exists entregaveis_demonstracoes_itens_sel on entregaveis.demonstracoes_itens;
create policy entregaveis_demonstracoes_itens_sel on entregaveis.demonstracoes_itens
  for select to authenticated
  using (exists (
    select 1 from entregaveis.demonstracoes p
     where p.id = demonstracoes_itens.demonstracao_id
       and (p.user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()))
  ));

drop policy if exists entregaveis_demonstracoes_ocultas_sel on entregaveis.demonstracoes_ocultas;
create policy entregaveis_demonstracoes_ocultas_sel on entregaveis.demonstracoes_ocultas
  for select to authenticated
  using (exists (
    select 1 from entregaveis.demonstracoes p
     where p.id = demonstracoes_ocultas.demonstracao_id
       and (p.user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()))
  ));

create or replace function entregaveis.df_grupos()
 returns table (grupo text)
 language sql
 immutable
as $$
  select *
    from (values ('AC'), ('ANC'), ('PC'), ('PNC'), ('PL'), ('dre'), ('orc')) as g(grupo);
$$;

create or replace function entregaveis.salvar_demonstracoes(p jsonb)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'entregaveis', 'shared', 'public', 'pg_temp'
as $$
declare
  v_user  uuid := auth.uid();
  v_id    uuid;
  v_ident jsonb := coalesce(p -> 'id', '{}'::jsonb);
  v_v0    jsonb := coalesce(p -> 'v' -> 0, '{}'::jsonb);
  v_v1    jsonb := coalesce(p -> 'v' -> 1, '{}'::jsonb);
  v_o     jsonb := coalesce(p -> 'o', '{}'::jsonb);
  v_txt   jsonb := coalesce(p -> 'txt', '{}'::jsonb);
  v_itens jsonb := case when jsonb_typeof(p -> 'itens') = 'array'
                        then p -> 'itens' else '[]'::jsonb end;
  v_ocult jsonb := coalesce(p -> 'ocultas', '{}'::jsonb);
begin
  if v_user is null then raise exception 'Sem sessao'; end if;

  insert into entregaveis.demonstracoes as df (
    user_id, company_id, setor, responsavel, ano0, ano1
  ) values (
    v_user, entregaveis.minha_empresa(),
    left(entregaveis.txt(v_ident, 'setor'), 200),
    left(entregaveis.txt(v_ident, 'responsavel'), 200),
    left(entregaveis.txt(v_ident, 'ano0'), 200),
    left(entregaveis.txt(v_ident, 'ano1'), 200)
  )
  on conflict (user_id) do update set
    setor = excluded.setor,
    responsavel = excluded.responsavel,
    ano0 = excluded.ano0,
    ano1 = excluded.ano1,
    company_id = coalesce(df.company_id, excluded.company_id)
  returning id into v_id;

  delete from entregaveis.demonstracoes_itens where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_itens (demonstracao_id, conta_key, grupo, nome, ordem)
  select v_id,
         i.item ->> 'conta',
         i.item ->> 'grupo',
         left(coalesce(i.item ->> 'nome', ''), 200),
         i.ord
    from (
      select item, (ordinalidade - 1)::int as ord
        from jsonb_array_elements(v_itens) with ordinality as t(item, ordinalidade)
    ) i
   where i.item ->> 'conta' ~ '^custom_[A-Za-z]+_[0-9]{1,6}$'
     and i.item ->> 'grupo' in (select grupo from entregaveis.df_grupos())
     and i.ord < 200
  on conflict (demonstracao_id, conta_key) do nothing;

  delete from entregaveis.demonstracoes_ocultas where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_ocultas (demonstracao_id, grupo, conta_key)
  select distinct v_id, g.grupo, c.conta
    from entregaveis.df_grupos() g
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(v_ocult -> g.grupo) = 'array'
           then v_ocult -> g.grupo else '[]'::jsonb end
    ) as c(conta)
   where c.conta in (select conta_key from entregaveis.df_contas());

  delete from entregaveis.demonstracoes_saldos where demonstracao_id = v_id;

  insert into entregaveis.demonstracoes_saldos (demonstracao_id, conta_key, ano0, ano1, orcado)
  select v_id, c.conta_key,
         left(coalesce(v_v0 ->> c.conta_key, ''), 40),
         left(coalesce(v_v1 ->> c.conta_key, ''), 40),
         case when c.ehdre then left(coalesce(v_o ->> c.conta_key, ''), 40) else '' end
    from entregaveis.df_contas() c;

  insert into entregaveis.demonstracoes_saldos (demonstracao_id, conta_key, ano0, ano1, orcado)
  select v_id, it.conta_key,
         left(coalesce(v_v0 ->> it.conta_key, ''), 40),
         left(coalesce(v_v1 ->> it.conta_key, ''), 40),
         left(coalesce(v_o ->> it.conta_key, ''), 40)
    from entregaveis.demonstracoes_itens it
   where it.demonstracao_id = v_id
  on conflict (demonstracao_id, conta_key) do nothing;

  delete from entregaveis.demonstracoes_textos where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_textos (demonstracao_id, chave, conteudo)
  select v_id, s.chave, left(coalesce(v_txt ->> s.chave, ''), 20000)
    from entregaveis.df_secoes() s;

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
      'setor', r.setor, 'responsavel', r.responsavel,
      'ano0', r.ano0, 'ano1', r.ano1
    ),
    'v', jsonb_build_array(
      (
        select coalesce(jsonb_object_agg(s.conta_key, s.ano0), '{}'::jsonb)
          from entregaveis.demonstracoes_saldos s where s.demonstracao_id = r.id
      ),
      (
        select coalesce(jsonb_object_agg(s.conta_key, s.ano1), '{}'::jsonb)
          from entregaveis.demonstracoes_saldos s where s.demonstracao_id = r.id
      )
    ),
    'o', (
      select coalesce(jsonb_object_agg(s.conta_key, s.orcado), '{}'::jsonb)
        from entregaveis.demonstracoes_saldos s where s.demonstracao_id = r.id
    ),
    'txt', (
      select coalesce(jsonb_object_agg(tx.chave, tx.conteudo), '{}'::jsonb)
        from entregaveis.demonstracoes_textos tx where tx.demonstracao_id = r.id
    ),
    'itens', (
      select coalesce(
               jsonb_agg(
                 jsonb_build_object('conta', it.conta_key, 'grupo', it.grupo, 'nome', it.nome)
                 order by it.ordem, it.conta_key
               ),
               '[]'::jsonb
             )
        from entregaveis.demonstracoes_itens it where it.demonstracao_id = r.id
    ),
    'ocultas', (
      select coalesce(jsonb_object_agg(x.grupo, x.contas), '{}'::jsonb)
        from (
          select oc.grupo, jsonb_agg(oc.conta_key order by oc.conta_key) as contas
            from entregaveis.demonstracoes_ocultas oc
           where oc.demonstracao_id = r.id
           group by oc.grupo
        ) x
    )
  );
end;
$$;

grant execute on function entregaveis.df_grupos() to authenticated;

comment on table entregaveis.demonstracoes_itens is
  'Contas que o aluno criou no Questionario de Demonstracoes Financeiras, alem do plano fixo do engine: o grupo onde a linha aparece, o nome digitado e a ordem. Os valores ficam em demonstracoes_saldos, como os das contas fixas.';

comment on table entregaveis.demonstracoes_ocultas is
  'Contas do plano fixo que o aluno escondeu, por grupo. A linha some do lancamento mas a conta continua existindo no engine; restaurar e apagar a linha daqui.';
