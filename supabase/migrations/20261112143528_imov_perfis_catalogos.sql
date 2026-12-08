create extension if not exists citext;

create schema if not exists imov_priv;
revoke all on schema imov_priv from public;
grant usage on schema imov_priv to authenticated;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'imov_papel') then
    create type public.imov_papel as enum ('gestor', 'coordenador', 'equipe');
  end if;
end $$;

create table if not exists public.imov_convites (
  email citext primary key,
  nome text not null,
  papel public.imov_papel not null default 'equipe',
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);

create table if not exists public.imov_perfis (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email citext not null unique,
  nome text not null,
  papel public.imov_papel not null default 'equipe',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create index if not exists imov_perfis_papel_idx on public.imov_perfis (papel) where ativo;

create or replace function imov_priv.papel()
returns public.imov_papel
language sql
stable
security definer
set search_path = ''
as $$
  select p.papel
  from public.imov_perfis p
  where p.user_id = (select auth.uid()) and p.ativo
$$;

revoke execute on function imov_priv.papel() from public;
grant execute on function imov_priv.papel() to authenticated;

create or replace function imov_priv.lanca()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select imov_priv.papel() in ('gestor', 'coordenador')
$$;

revoke execute on function imov_priv.lanca() from public;
grant execute on function imov_priv.lanca() to authenticated;

create or replace function imov_priv.gestor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select imov_priv.papel() = 'gestor'
$$;

revoke execute on function imov_priv.gestor() from public;
grant execute on function imov_priv.gestor() to authenticated;

create table if not exists public.imov_pessoas (
  id text primary key,
  nome text not null,
  funcao text not null,
  entra_em text,
  ordem smallint not null,
  ativo boolean not null default true
);

create table if not exists public.imov_motivos_perda (
  id text primary key,
  nome text not null,
  ordem smallint not null,
  ativo boolean not null default true
);

create table if not exists public.imov_rituais (
  id text primary key,
  horario text not null,
  titulo text not null,
  detalhe text not null,
  ordem smallint not null,
  so_sexta boolean not null default false,
  ativo boolean not null default true
);

create table if not exists public.imov_indicadores (
  id text primary key,
  nome text not null,
  meta_rotulo text not null,
  meta_verde numeric not null,
  meta_amarelo numeric not null,
  menor_melhor boolean not null default false,
  unidade text not null default '%',
  ordem smallint not null,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

create table if not exists public.imov_scripts (
  id text primary key,
  categoria text not null check (categoria in ('wpp', 'tel', 'obj', 'fu')),
  titulo text not null,
  quem text not null,
  mensagem text not null,
  nota text,
  ordem smallint not null,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

create index if not exists imov_scripts_categoria_idx on public.imov_scripts (categoria, ordem) where ativo;

create table if not exists public.imov_config (
  chave text primary key,
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

alter table public.imov_convites enable row level security;
alter table public.imov_perfis enable row level security;
alter table public.imov_pessoas enable row level security;
alter table public.imov_motivos_perda enable row level security;
alter table public.imov_rituais enable row level security;
alter table public.imov_indicadores enable row level security;
alter table public.imov_scripts enable row level security;
alter table public.imov_config enable row level security;

drop policy if exists imov_convites_gestor on public.imov_convites;
create policy imov_convites_gestor on public.imov_convites
  for all to authenticated
  using ((select imov_priv.gestor()))
  with check ((select imov_priv.gestor()));

drop policy if exists imov_perfis_le on public.imov_perfis;
create policy imov_perfis_le on public.imov_perfis
  for select to authenticated
  using (user_id = (select auth.uid()) or (select imov_priv.gestor()));

drop policy if exists imov_perfis_gestor on public.imov_perfis;
create policy imov_perfis_gestor on public.imov_perfis
  for all to authenticated
  using ((select imov_priv.gestor()))
  with check ((select imov_priv.gestor()));

drop policy if exists imov_pessoas_le on public.imov_pessoas;
create policy imov_pessoas_le on public.imov_pessoas
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_pessoas_gestor on public.imov_pessoas;
create policy imov_pessoas_gestor on public.imov_pessoas
  for all to authenticated
  using ((select imov_priv.gestor()))
  with check ((select imov_priv.gestor()));

drop policy if exists imov_motivos_le on public.imov_motivos_perda;
create policy imov_motivos_le on public.imov_motivos_perda
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_motivos_gestor on public.imov_motivos_perda;
create policy imov_motivos_gestor on public.imov_motivos_perda
  for all to authenticated
  using ((select imov_priv.gestor()))
  with check ((select imov_priv.gestor()));

drop policy if exists imov_rituais_le on public.imov_rituais;
create policy imov_rituais_le on public.imov_rituais
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_rituais_gestor on public.imov_rituais;
create policy imov_rituais_gestor on public.imov_rituais
  for all to authenticated
  using ((select imov_priv.gestor()))
  with check ((select imov_priv.gestor()));

drop policy if exists imov_indicadores_le on public.imov_indicadores;
create policy imov_indicadores_le on public.imov_indicadores
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_indicadores_gestor on public.imov_indicadores;
create policy imov_indicadores_gestor on public.imov_indicadores
  for all to authenticated
  using ((select imov_priv.gestor()))
  with check ((select imov_priv.gestor()));

drop policy if exists imov_scripts_le on public.imov_scripts;
create policy imov_scripts_le on public.imov_scripts
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_scripts_lanca on public.imov_scripts;
create policy imov_scripts_lanca on public.imov_scripts
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_config_le on public.imov_config;
create policy imov_config_le on public.imov_config
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_config_lanca on public.imov_config;
create policy imov_config_lanca on public.imov_config
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

create or replace function public.imov_entrar()
returns public.imov_perfis
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_perfil public.imov_perfis;
  v_convite public.imov_convites;
begin
  if v_uid is null then
    raise exception 'sem_sessao' using errcode = '28000';
  end if;

  select u.email into v_email from auth.users u where u.id = v_uid;

  select * into v_perfil from public.imov_perfis p where p.user_id = v_uid;
  if found then
    if v_perfil.email is distinct from v_email then
      update public.imov_perfis set email = v_email where user_id = v_uid returning * into v_perfil;
    end if;
    return v_perfil;
  end if;

  select * into v_convite from public.imov_convites c where c.email = v_email;
  if not found then
    raise exception 'sem_convite' using errcode = '42501';
  end if;

  insert into public.imov_perfis (user_id, email, nome, papel)
  values (v_uid, v_email, v_convite.nome, v_convite.papel)
  returning * into v_perfil;

  update public.imov_convites set usado_em = now() where email = v_email;

  return v_perfil;
end $$;

revoke execute on function public.imov_entrar() from public, anon;
grant execute on function public.imov_entrar() to authenticated;;
