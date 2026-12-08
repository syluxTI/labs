-- O schema `entregaveis` guarda os dados, mas NAO precisa estar na lista de
-- schemas expostos do PostgREST: expor um schema novo exige um passo manual no
-- Dashboard de producao (Settings > API > Exposed schemas) que, esquecido,
-- derruba a feature com "Invalid schema: entregaveis" e nenhum erro no servidor.
--
-- Em vez disso, a API publica sai pelo `academia`, que ja e exposto. Estas sao
-- cascas finas: `security invoker`, de modo que as funcoes de dentro (que sao
-- `security definer`) continuam fazendo a propria checagem de auth.uid().

create or replace function academia.ler_plano_estrategico(p_user uuid default null)
 returns jsonb
 language sql
 stable
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
  select entregaveis.ler_plano_estrategico(p_user);
$$;

create or replace function academia.salvar_plano_estrategico(p jsonb)
 returns uuid
 language sql
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
  select entregaveis.salvar_plano_estrategico(p);
$$;

create or replace function academia.ler_organograma(p_user uuid default null)
 returns jsonb
 language sql
 stable
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
  select entregaveis.ler_organograma(p_user);
$$;

create or replace function academia.salvar_organograma(p jsonb)
 returns uuid
 language sql
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
  select entregaveis.salvar_organograma(p);
$$;

create or replace function academia.ler_demonstracoes(p_user uuid default null)
 returns jsonb
 language sql
 stable
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
  select entregaveis.ler_demonstracoes(p_user);
$$;

create or replace function academia.salvar_demonstracoes(p jsonb)
 returns uuid
 language sql
 set search_path to 'entregaveis', 'public', 'pg_temp'
as $$
  select entregaveis.salvar_demonstracoes(p);
$$;

grant execute on function academia.ler_plano_estrategico(uuid) to authenticated;
grant execute on function academia.salvar_plano_estrategico(jsonb) to authenticated;
grant execute on function academia.ler_organograma(uuid) to authenticated;
grant execute on function academia.salvar_organograma(jsonb) to authenticated;
grant execute on function academia.ler_demonstracoes(uuid) to authenticated;
grant execute on function academia.salvar_demonstracoes(jsonb) to authenticated;

comment on function academia.salvar_plano_estrategico(jsonb) is
  'Casca exposta pelo PostgREST. O dado vive em entregaveis.plano_estrategico e nas tabelas filhas.';
