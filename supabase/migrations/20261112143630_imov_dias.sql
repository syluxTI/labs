create table if not exists public.imov_dias (
  data date primary key,
  responsavel text not null default 'Tauan',
  meta_agendamentos integer not null default 0 check (meta_agendamentos >= 0),
  ausencias text not null default '',
  entrada_wpp integer not null default 0 check (entrada_wpp >= 0),
  entrada_tel integer not null default 0 check (entrada_tel >= 0),
  entrada_site integer not null default 0 check (entrada_site >= 0),
  entrada_presencial integer not null default 0 check (entrada_presencial >= 0),
  assumidos_3min integer not null default 0 check (assumidos_3min >= 0),
  esperaram_5min integer not null default 0 check (esperaram_5min >= 0),
  ligacoes_perdidas integer not null default 0 check (ligacoes_perdidas >= 0),
  ligacoes_retornadas integer not null default 0 check (ligacoes_retornadas >= 0),
  quentes integer not null default 0 check (quentes >= 0),
  mornos integer not null default 0 check (mornos >= 0),
  frios integer not null default 0 check (frios >= 0),
  quentes_agendados integer not null default 0 check (quentes_agendados >= 0),
  qualificados integer not null default 0 check (qualificados >= 0),
  horario_ofertado integer not null default 0 check (horario_ofertado >= 0),
  agendados integer not null default 0 check (agendados >= 0),
  perdidos integer not null default 0 check (perdidos >= 0),
  d1_consultas integer not null default 0 check (d1_consultas >= 0),
  d1_confirmadas integer not null default 0 check (d1_confirmadas >= 0),
  compareceram integer not null default 0 check (compareceram >= 0),
  faltaram integer not null default 0 check (faltaram >= 0),
  faltas_reagendadas integer not null default 0 check (faltas_reagendadas >= 0),
  gargalo text not null default '',
  funcionou text not null default '',
  acoes text not null default '',
  auditoria_conversas integer not null default 0 check (auditoria_conversas >= 0),
  auditoria_nota numeric(3, 1) not null default 0 check (auditoria_nota >= 0 and auditoria_nota <= 8),
  conferido text not null default '' check (conferido in ('', 'ok', 'div')),
  parecer text not null default '',
  origem text not null default 'app' check (origem in ('app', 'navegador', 'importado', 'legado')),
  salvo_em timestamptz not null default now(),
  salvo_por uuid references auth.users (id) on delete set null
);

create index if not exists imov_dias_salvo_em_idx on public.imov_dias (salvo_em desc);

create table if not exists public.imov_dia_amostras (
  dia date not null references public.imov_dias (data) on delete cascade,
  ordem smallint not null check (ordem between 1 and 10),
  segundos integer not null check (segundos >= 0),
  primary key (dia, ordem)
);

create table if not exists public.imov_dia_perdas (
  dia date not null references public.imov_dias (data) on delete cascade,
  motivo text not null references public.imov_motivos_perda (id),
  quantidade integer not null check (quantidade >= 0),
  primary key (dia, motivo)
);

create index if not exists imov_dia_perdas_motivo_idx on public.imov_dia_perdas (motivo);

create table if not exists public.imov_dia_pessoas (
  dia date not null references public.imov_dias (data) on delete cascade,
  pessoa text not null references public.imov_pessoas (id),
  leads integer not null default 0 check (leads >= 0),
  agendamentos integer not null default 0 check (agendamentos >= 0),
  primary key (dia, pessoa)
);

create index if not exists imov_dia_pessoas_pessoa_idx on public.imov_dia_pessoas (pessoa);

create table if not exists public.imov_dia_rituais (
  dia date not null references public.imov_dias (data) on delete cascade,
  ritual text not null references public.imov_rituais (id),
  cumprido boolean not null,
  primary key (dia, ritual)
);

create index if not exists imov_dia_rituais_ritual_idx on public.imov_dia_rituais (ritual);

create table if not exists public.imov_dia_pendentes (
  id bigint generated always as identity primary key,
  dia date not null references public.imov_dias (data) on delete cascade,
  ordem smallint not null,
  nome text not null check (length(btrim(nome)) > 0),
  temperatura text not null check (temperatura in ('Quente', 'Morno')),
  etapa text not null,
  proximo_passo text not null default '',
  dono text not null default '',
  prazo text not null default '',
  unique (dia, ordem)
);

create index if not exists imov_dia_pendentes_dia_idx on public.imov_dia_pendentes (dia);

create table if not exists public.imov_dias_historico (
  id bigint generated always as identity primary key,
  data date not null,
  acao text not null check (acao in ('salvar', 'importar', 'apagar', 'legado')),
  payload jsonb,
  registrado_em timestamptz not null default now(),
  registrado_por uuid references auth.users (id) on delete set null
);

create index if not exists imov_dias_historico_data_idx on public.imov_dias_historico (data, id desc);

alter table public.imov_dias enable row level security;
alter table public.imov_dia_amostras enable row level security;
alter table public.imov_dia_perdas enable row level security;
alter table public.imov_dia_pessoas enable row level security;
alter table public.imov_dia_rituais enable row level security;
alter table public.imov_dia_pendentes enable row level security;
alter table public.imov_dias_historico enable row level security;

drop policy if exists imov_dias_le on public.imov_dias;
create policy imov_dias_le on public.imov_dias
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_dias_lanca on public.imov_dias;
create policy imov_dias_lanca on public.imov_dias
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_dia_amostras_le on public.imov_dia_amostras;
create policy imov_dia_amostras_le on public.imov_dia_amostras
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_dia_amostras_lanca on public.imov_dia_amostras;
create policy imov_dia_amostras_lanca on public.imov_dia_amostras
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_dia_perdas_le on public.imov_dia_perdas;
create policy imov_dia_perdas_le on public.imov_dia_perdas
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_dia_perdas_lanca on public.imov_dia_perdas;
create policy imov_dia_perdas_lanca on public.imov_dia_perdas
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_dia_pessoas_le on public.imov_dia_pessoas;
create policy imov_dia_pessoas_le on public.imov_dia_pessoas
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_dia_pessoas_lanca on public.imov_dia_pessoas;
create policy imov_dia_pessoas_lanca on public.imov_dia_pessoas
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_dia_rituais_le on public.imov_dia_rituais;
create policy imov_dia_rituais_le on public.imov_dia_rituais
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_dia_rituais_lanca on public.imov_dia_rituais;
create policy imov_dia_rituais_lanca on public.imov_dia_rituais
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_dia_pendentes_le on public.imov_dia_pendentes;
create policy imov_dia_pendentes_le on public.imov_dia_pendentes
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_dia_pendentes_lanca on public.imov_dia_pendentes;
create policy imov_dia_pendentes_lanca on public.imov_dia_pendentes
  for all to authenticated
  using ((select imov_priv.lanca()))
  with check ((select imov_priv.lanca()));

drop policy if exists imov_historico_le on public.imov_dias_historico;
create policy imov_historico_le on public.imov_dias_historico
  for select to authenticated using ((select imov_priv.papel()) is not null);

drop policy if exists imov_historico_grava on public.imov_dias_historico;
create policy imov_historico_grava on public.imov_dias_historico
  for insert to authenticated with check ((select imov_priv.lanca()));;
