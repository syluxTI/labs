create schema if not exists entregaveis;

grant usage on schema entregaveis to authenticated, service_role;

do $$ begin
  create type entregaveis.swot_quadrante as enum ('F', 'W', 'O', 'T');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.plano_origem as enum ('fo', 'wo', 'ft', 'wt');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.plano_kpi as enum ('fat', 'margem', 'ticket', 'novos', 'cac', 'caixa');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.plano_prioridade as enum ('c1', 'c2', 'c3', 'c4');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.maturidade as enum ('informal', 'transicao', 'estruturado');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.org_grupo as enum ('etica', 'lgpd', 'checklist');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.org_no_kind as enum ('dir', 'area', 'ext');
exception when duplicate_object then null; end $$;

do $$ begin
  create type entregaveis.df_grupo as enum ('AC', 'ANC', 'PC', 'PNC', 'PL');
exception when duplicate_object then null; end $$;

create or replace function entregaveis.touch()
 returns trigger
 language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function entregaveis.minha_empresa()
 returns uuid
 language sql
 stable security definer
 set search_path to 'shared', 'public', 'pg_temp'
as $$
  select uc.company_id
    from shared.users_companies uc
   where uc.user_id = auth.uid()
   order by uc.granted_at desc nulls last
   limit 1;
$$;

create or replace function entregaveis.pode_ver_tudo()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $$
  select public.is_internal_staff(auth.uid());
$$;

grant execute on function entregaveis.minha_empresa() to authenticated;
grant execute on function entregaveis.pode_ver_tudo() to authenticated;

-- ===========================================================================
-- Plano Estratégico
-- ===========================================================================

create table if not exists entregaveis.plano_estrategico (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null unique references auth.users(id) on delete cascade,
  company_id     uuid references shared.companies(id) on delete set null,
  empresa_nome   text not null default '',
  responsavel    text not null default '',
  setor          text not null default '',
  faixa          text not null default '',
  maturidade     entregaveis.maturidade,
  equipe         integer,
  inicio         text not null default '',
  base_fat       numeric(16, 2),
  base_custos    numeric(16, 2),
  base_vendas    numeric(16, 2),
  base_novos     numeric(16, 2),
  base_mkt       numeric(16, 2),
  base_caixa     numeric(16, 2),
  cruz_fo        text not null default '',
  cruz_wo        text not null default '',
  cruz_ft        text not null default '',
  cruz_wt        text not null default '',
  tempo_est      numeric(8, 2),
  tempo_tat      numeric(8, 2),
  tempo_op       numeric(8, 2),
  tempo_meta_est numeric(8, 2),
  tempo_bloco    text not null default '',
  prioridade_1   text not null default '',
  prioridade_2   text not null default '',
  prioridade_3   text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists entregaveis.plano_swot (
  id       uuid primary key default gen_random_uuid(),
  plano_id uuid not null references entregaveis.plano_estrategico(id) on delete cascade,
  quadrante entregaveis.swot_quadrante not null,
  texto    text not null,
  ordem    integer not null default 0
);
create index if not exists idx_plano_swot_plano on entregaveis.plano_swot (plano_id, quadrante, ordem);

create table if not exists entregaveis.plano_objetivos (
  id         uuid primary key default gen_random_uuid(),
  plano_id   uuid not null references entregaveis.plano_estrategico(id) on delete cascade,
  chave      text not null,
  ordem      integer not null default 0,
  titulo     text not null default '',
  porque     text not null default '',
  origem     entregaveis.plano_origem,
  kpi        entregaveis.plano_kpi,
  unique (plano_id, chave)
);
create index if not exists idx_plano_objetivos_plano on entregaveis.plano_objetivos (plano_id, ordem);

create table if not exists entregaveis.plano_metas (
  plano_id uuid not null references entregaveis.plano_estrategico(id) on delete cascade,
  kpi      entregaveis.plano_kpi not null,
  valor    numeric(16, 2),
  primary key (plano_id, kpi)
);

create table if not exists entregaveis.plano_pendencias (
  id            uuid primary key default gen_random_uuid(),
  plano_id      uuid not null references entregaveis.plano_estrategico(id) on delete cascade,
  chave         text not null,
  ordem         integer not null default 0,
  texto         text not null default '',
  classificacao entregaveis.plano_prioridade,
  feito         boolean not null default false,
  unique (plano_id, chave)
);

create table if not exists entregaveis.plano_acoes (
  id          uuid primary key default gen_random_uuid(),
  plano_id    uuid not null references entregaveis.plano_estrategico(id) on delete cascade,
  chave       text not null,
  ordem       integer not null default 0,
  o_que       text not null default '',
  objetivo_chave text,
  quem        text not null default '',
  quando      date,
  onde        text not null default '',
  como        text not null default '',
  quanto      numeric(16, 2),
  status      text not null default 'A fazer',
  unique (plano_id, chave),
  constraint plano_acoes_status_chk check (status in ('A fazer', 'Em andamento', 'Concluída'))
);
create index if not exists idx_plano_acoes_plano on entregaveis.plano_acoes (plano_id, ordem);

create table if not exists entregaveis.plano_meses (
  plano_id uuid not null references entregaveis.plano_estrategico(id) on delete cascade,
  periodo  text not null,
  fat      numeric(16, 2),
  custos   numeric(16, 2),
  vendas   numeric(16, 2),
  novos    numeric(16, 2),
  mkt      numeric(16, 2),
  caixa    numeric(16, 2),
  avancou  text not null default '',
  travou   text not null default '',
  ajustes  text not null default '',
  nota     numeric(4, 1),
  primary key (plano_id, periodo),
  constraint plano_meses_periodo_chk check (periodo ~ '^\d{4}-\d{2}$')
);

-- ===========================================================================
-- Organograma
-- ===========================================================================

create table if not exists entregaveis.organograma (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null unique references auth.users(id) on delete cascade,
  company_id              uuid references shared.companies(id) on delete set null,
  empresa                 text not null default '',
  responsavel             text not null default '',
  cidade                  text not null default '',
  data_elaboracao         date,
  proxima_revisao         date,
  porque_decide           text not null default '',
  porque_duvidas          text not null default '',
  atividades              text not null default '',
  lgpd_guarda             text not null default '',
  lgpd_acesso             text not null default '',
  validacao_data          date,
  validacao_participantes text not null default '',
  validacao_ajustes       text not null default '',
  validacao_publicacao    text not null default '',
  tela                    jsonb not null default '{}'::jsonb,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create table if not exists entregaveis.organograma_marcacoes (
  organograma_id uuid not null references entregaveis.organograma(id) on delete cascade,
  grupo          entregaveis.org_grupo not null,
  chave          text not null,
  primary key (organograma_id, grupo, chave)
);

create table if not exists entregaveis.organograma_areas (
  id             uuid primary key default gen_random_uuid(),
  organograma_id uuid not null references entregaveis.organograma(id) on delete cascade,
  ordem          integer not null default 0,
  area           text not null default '',
  funcao         text not null default '',
  responsavel    text not null default '',
  reporta_a      text not null default '',
  acumula        text not null default '',
  observacao     text not null default ''
);
create index if not exists idx_org_areas on entregaveis.organograma_areas (organograma_id, ordem);

create table if not exists entregaveis.organograma_pessoas (
  id             uuid primary key default gen_random_uuid(),
  organograma_id uuid not null references entregaveis.organograma(id) on delete cascade,
  ordem          integer not null default 0,
  nome           text not null default '',
  funcao         text not null default '',
  area           text not null default '',
  lider          text not null default ''
);
create index if not exists idx_org_pessoas on entregaveis.organograma_pessoas (organograma_id, ordem);

create table if not exists entregaveis.organograma_nos (
  organograma_id uuid not null references entregaveis.organograma(id) on delete cascade,
  no_id          text not null,
  parent_no_id   text,
  kind           entregaveis.org_no_kind not null default 'area',
  titulo         text not null default '',
  sub            text not null default '',
  responsavel    text not null default '',
  funcoes        text[] not null default '{}',
  equipe         text not null default '',
  x              numeric(10, 2),
  y              numeric(10, 2),
  primary key (organograma_id, no_id)
);

-- ===========================================================================
-- Demonstrações Financeiras
-- ===========================================================================

create table if not exists entregaveis.demonstracoes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references auth.users(id) on delete cascade,
  company_id  uuid references shared.companies(id) on delete set null,
  matricula   text not null default '',
  turma       text not null default '',
  professor   text not null default '',
  empresa     text not null default '',
  setor       text not null default '',
  ano0        text not null default '',
  ano1        text not null default '',
  submissao   uuid,
  enviado_em  timestamptz,
  contador    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists entregaveis.demonstracoes_contas (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  conta_key       text not null,
  ordem           integer not null default 0,
  grupo           entregaveis.df_grupo not null,
  codigo          text not null default '',
  nome            text not null default '',
  categoria       text not null default '',
  credora         boolean not null default false,
  customizada     boolean not null default false,
  valor_ano0      text not null default '',
  valor_ano1      text not null default '',
  primary key (demonstracao_id, conta_key)
);

create table if not exists entregaveis.demonstracoes_dre (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  conta_key       text not null,
  ano0            text not null default '',
  ano1            text not null default '',
  orcado          text not null default '',
  primary key (demonstracao_id, conta_key)
);

create table if not exists entregaveis.demonstracoes_respostas (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  campo           text not null,
  secao           text not null default '',
  resposta        text not null default '',
  primary key (demonstracao_id, campo)
);
create index if not exists idx_df_respostas_secao
  on entregaveis.demonstracoes_respostas (demonstracao_id, secao);

create table if not exists entregaveis.demonstracoes_textos (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  chave           text not null,
  conteudo        text not null default '',
  primary key (demonstracao_id, chave)
);

create table if not exists entregaveis.demonstracoes_etapas (
  demonstracao_id uuid not null references entregaveis.demonstracoes(id) on delete cascade,
  etapa           text not null,
  primary key (demonstracao_id, etapa)
);

do $$
declare
  t text;
begin
  foreach t in array array[
    'plano_estrategico', 'organograma', 'demonstracoes'
  ] loop
    execute format('drop trigger if exists trg_%s_touch on entregaveis.%I', t, t);
    execute format(
      'create trigger trg_%s_touch before update on entregaveis.%I for each row execute function entregaveis.touch()',
      t, t
    );
  end loop;
end $$;
