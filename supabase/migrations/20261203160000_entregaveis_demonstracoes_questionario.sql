alter table entregaveis.demonstracoes
  add column if not exists responsavel text not null default '';

create table if not exists entregaveis.demonstracoes_saldos (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  conta_key       text not null,
  ano0            text not null default '',
  ano1            text not null default '',
  orcado          text not null default '',
  primary key (demonstracao_id, conta_key)
);

do $$ begin
  if to_regclass('entregaveis.demonstracoes_contas') is not null then
    insert into entregaveis.demonstracoes_saldos (demonstracao_id, conta_key, ano0, ano1, orcado)
    select demonstracao_id, conta_key, valor_ano0, valor_ano1, ''
      from entregaveis.demonstracoes_contas
    on conflict (demonstracao_id, conta_key) do nothing;
  end if;

  if to_regclass('entregaveis.demonstracoes_dre') is not null then
    insert into entregaveis.demonstracoes_saldos (demonstracao_id, conta_key, ano0, ano1, orcado)
    select demonstracao_id, conta_key, ano0, ano1, orcado
      from entregaveis.demonstracoes_dre
    on conflict (demonstracao_id, conta_key) do nothing;
  end if;
end $$;

drop table if exists entregaveis.demonstracoes_contas;
drop table if exists entregaveis.demonstracoes_dre;
drop table if exists entregaveis.demonstracoes_respostas;
drop table if exists entregaveis.demonstracoes_etapas;
drop type if exists entregaveis.df_grupo;

alter table entregaveis.demonstracoes
  drop column if exists matricula,
  drop column if exists turma,
  drop column if exists professor,
  drop column if exists empresa,
  drop column if exists submissao,
  drop column if exists enviado_em,
  drop column if exists contador;

alter table entregaveis.demonstracoes_saldos enable row level security;
revoke all on entregaveis.demonstracoes_saldos from authenticated;
grant select on entregaveis.demonstracoes_saldos to authenticated;

drop policy if exists entregaveis_demonstracoes_saldos_sel on entregaveis.demonstracoes_saldos;
create policy entregaveis_demonstracoes_saldos_sel on entregaveis.demonstracoes_saldos
  for select to authenticated
  using (exists (
    select 1 from entregaveis.demonstracoes p
     where p.id = demonstracoes_saldos.demonstracao_id
       and (p.user_id = (select auth.uid()) or (select entregaveis.pode_ver_tudo()))
  ));

create or replace function entregaveis.df_contas()
 returns table (conta_key text, ehdre boolean)
 language sql
 immutable
as $$
  select *
    from (values
      ('caixa', false), ('aplic', false), ('clientes', false), ('estoques', false),
      ('outAC', false), ('rlp', false), ('invest', false), ('imob', false),
      ('intang', false), ('fornec', false), ('empCP', false), ('obrig', false),
      ('outPC', false), ('outPNC', false), ('empLP', false), ('capital', false),
      ('reservas', false),
      ('rb', true), ('ded', true), ('cmv', true), ('dv', true), ('da', true),
      ('outras', true), ('depr', true), ('recfin', true), ('despfin', true),
      ('ir', true)
    ) as c(conta_key, ehdre);
$$;

create or replace function entregaveis.df_secoes()
 returns table (chave text)
 language sql
 immutable
as $$
  select *
    from (values
      ('bp'), ('dre'), ('liq'), ('end'), ('rent'), ('cic'), ('cg'), ('dfc'),
      ('orc'), ('diag'), ('rec')
    ) as s(chave);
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

  delete from entregaveis.demonstracoes_saldos where demonstracao_id = v_id;
  insert into entregaveis.demonstracoes_saldos (demonstracao_id, conta_key, ano0, ano1, orcado)
  select v_id, c.conta_key,
         left(coalesce(v_v0 ->> c.conta_key, ''), 40),
         left(coalesce(v_v1 ->> c.conta_key, ''), 40),
         case when c.ehdre then left(coalesce(v_o ->> c.conta_key, ''), 40) else '' end
    from entregaveis.df_contas() c;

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
    )
  );
end;
$$;

grant execute on function entregaveis.salvar_demonstracoes(jsonb) to authenticated;
grant execute on function entregaveis.ler_demonstracoes(uuid) to authenticated;

comment on table entregaveis.demonstracoes_saldos is
  'Um valor digitado por conta do Questionario de Demonstracoes Financeiras: ano0, ano1 e, nas contas da DRE, o orcado do exercicio atual. O plano de contas e fixo e vive no codigo.';
