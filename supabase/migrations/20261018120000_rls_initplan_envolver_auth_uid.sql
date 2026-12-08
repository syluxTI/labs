-- ============================================================================
-- RLS: envolver auth.uid() (e os helpers que só dependem dele) em sub-SELECT
-- ============================================================================
--
-- Problema medido em 2026-10-18 (prod, pg_stat_statements, janela de ~62 dias):
-- 419 das 581 policies chamavam `auth.uid()` direto no predicado. Sem o
-- sub-SELECT o Postgres reavalia a expressão em CADA linha varrida. Casos
-- medidos:
--
--   shared.user_roles_v2  1.039 linhas, 4 policies permissivas de SELECT, uma
--                         delas `is_internal_staff(auth.uid())`
--                         → ~4.000 chamadas de função por query → 203 ms
--   shared.profiles       205 ms (can_view_profile(auth.uid(), id))
--   core.meetings         200 ms (core.is_engagement_owner(auth.uid(), ...))
--   public.get_maturity_by_pillar()  2.174 ms de média — a função é STABLE e
--                         NÃO é security definer, então o RLS de
--                         vanguard.diagnostic_answers (24.051 linhas) roda por
--                         linha: `is_internal_staff(auth.uid())` 24 mil vezes
--                         só pra montar o gráfico do dashboard do admin.
--
-- Com o predicado dentro de `(select ...)` o planner o transforma em InitPlan:
-- avaliado UMA vez por query, não por linha. Mesma semântica (as expressões
-- envolvidas por inteiro não referenciam coluna nenhuma), zero mudança de
-- permissão.
--
-- A reescrita é textual, sobre o `pg_get_expr` de cada policy:
--
--   1. desfaz um wrap anterior de `auth.uid()`, pra rodar duas vezes não gerar
--      `(select (select auth.uid()))`. (Rodar de novo ainda deixaria um
--      aninhamento redundante nos casos do passo 2 — `( SELECT (select
--      is_internal_staff(auth.uid())) AS ...)` — válido e com o mesmo plano,
--      mas esta migration é de aplicação única mesmo;)
--   2. `fn(auth.uid())` e `fn(auth.uid(), 'literal')` → `(select fn(...))`.
--      Envolve a chamada INTEIRA, porque é ela que custa caro. Só casa quando
--      os argumentos são auth.uid() e literais, isto é, quando a expressão não
--      depende de coluna — aí o resultado é constante na query;
--   3. o que sobrar de `auth.uid()` (ex.: `user_id = auth.uid()`,
--      `user_in_company(auth.uid(), company_id)`, que dependem de coluna)
--      → `(select auth.uid())`.
--
-- Validação feita antes de escrever esta migration: as 463 expressões
-- resultantes (qual + with_check das 419 policies) foram passadas uma a uma por
-- `EXPLAIN (costs off) SELECT 1 FROM <tabela> WHERE <nova expressão>` em
-- produção — 463 parseiam e planejam, 0 falham. Nenhuma sobrou com `auth.uid()`
-- solto e nenhuma ficou com wrap duplo.
--
-- Fora do alcance de propósito:
--   * `storage.objects` (62 policies) é de supabase_storage_admin — tentado em
--     bloco tolerante a erro no fim, porque um ALTER negado ali não deve
--     derrubar a migration;
--   * schema `quarantine` (tabelas arquivadas) — ninguém consulta;
--   * consolidar as 882 policies permissivas duplicadas: depois deste wrap cada
--     policy duplicada custa um InitPlan avaliado uma vez, ou seja ~0. O que
--     doía era a chamada por linha, não a quantidade de policies.
-- ============================================================================

-- Helper temporário (morre no fim da transação da migration) só pra não
-- repetir a cadeia de regex em cada lugar.
create function pg_temp.brl_wrap_auth(expr text) returns text
language sql
immutable
as $fn$
  select replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            coalesce($1, ''),
            -- 1. desfaz wrap anterior (case-insensitive: o pg_get_expr imprime
            --    `( SELECT auth.uid() AS uid)`, esta migration escreve
            --    `(select auth.uid())`)
            '\(\s*select\s+auth\.uid\(\)(\s+as\s+[a-z_0-9]+)?\s*\)', 'auth.uid()', 'gi'),
          -- 2a. fn(auth.uid(), 'literal')
          '([a-z_0-9]+\.)?([a-z_0-9]+)\(auth\.uid\(\), (''[^'']*''(::[a-zA-Z_0-9."]+)?)\)',
          '(select \1\2(@UID@, \3))', 'g'),
        -- 2b. fn(auth.uid())
        '([a-z_0-9]+\.)?([a-z_0-9]+)\(auth\.uid\(\)\)',
        '(select \1\2(@UID@))', 'g'),
      -- 3. auth.uid() restante (os que dependem de coluna)
      'auth\.uid\(\)', '(select auth.uid())', 'g'),
    '@UID@', 'auth.uid()')
$fn$;

do $$
declare
  r record;
  app_schemas text[] := array[
    'public', 'shared', 'core', 'vanguard', 'match',
    'maestro', 'academia', 'atlas', 'salus', 'leads'
  ];
  sql text;
  n_ok int := 0;
  n_fail int := 0;
  first_error text;
begin
  for r in
    select
      p.schemaname,
      p.tablename,
      p.policyname,
      p.qual is not null as has_qual,
      p.with_check is not null as has_check,
      pg_temp.brl_wrap_auth(p.qual) as new_qual,
      pg_temp.brl_wrap_auth(p.with_check) as new_with_check
    from pg_policies p
    where p.schemaname = any (app_schemas)
      and (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) ~ 'auth\.uid\(\)'
  loop
    sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if r.has_qual then
      sql := sql || format(' using (%s)', r.new_qual);
    end if;
    if r.has_check then
      sql := sql || format(' with check (%s)', r.new_with_check);
    end if;

    begin
      execute sql;
      n_ok := n_ok + 1;
    exception
      when others then
        n_fail := n_fail + 1;
        if first_error is null then
          first_error := format('%s.%s / %s: %s',
            r.schemaname, r.tablename, r.policyname, sqlerrm);
        end if;
    end;
  end loop;

  raise notice 'RLS initplan: % policies reescritas, % falhas', n_ok, n_fail;

  -- Nos schemas da aplicação uma falha é erro de verdade: aborta a migration
  -- inteira em vez de deixar metade aplicada.
  if n_fail > 0 then
    raise exception 'RLS initplan: % policy(ies) falharam. Primeira: %',
      n_fail, first_error;
  end if;
end $$;

-- Mesma reescrita para storage.objects, tolerante a falha: a tabela é de
-- supabase_storage_admin e o ALTER pode ser negado dependendo do grant do papel
-- `postgres` no projeto. Se for negado, apenas avisa.
do $$
declare
  r record;
  sql text;
  n_ok int := 0;
  n_fail int := 0;
begin
  for r in
    select
      p.policyname,
      p.qual is not null as has_qual,
      p.with_check is not null as has_check,
      pg_temp.brl_wrap_auth(p.qual) as new_qual,
      pg_temp.brl_wrap_auth(p.with_check) as new_with_check
    from pg_policies p
    where p.schemaname = 'storage'
      and p.tablename = 'objects'
      and (coalesce(p.qual, '') || ' ' || coalesce(p.with_check, '')) ~ 'auth\.uid\(\)'
  loop
    sql := format('alter policy %I on storage.objects', r.policyname);
    if r.has_qual then
      sql := sql || format(' using (%s)', r.new_qual);
    end if;
    if r.has_check then
      sql := sql || format(' with check (%s)', r.new_with_check);
    end if;

    begin
      execute sql;
      n_ok := n_ok + 1;
    exception
      when others then
        n_fail := n_fail + 1;
    end;
  end loop;

  if n_fail > 0 then
    raise notice 'storage.objects: % policies reescritas, % negadas (esperado se o papel postgres não é membro de supabase_storage_admin)',
      n_ok, n_fail;
  else
    raise notice 'storage.objects: % policies reescritas', n_ok;
  end if;
end $$;
