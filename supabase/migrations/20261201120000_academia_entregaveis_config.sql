create table if not exists academia.entregaveis_config (
  entregavel_id text primary key,
  bloqueado boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table academia.entregaveis_config enable row level security;

drop policy if exists "academia_entregaveis_config_read" on academia.entregaveis_config;
create policy "academia_entregaveis_config_read"
  on academia.entregaveis_config
  for select
  using ((select academia.is_staff()) or (select academia.has_access()));

drop policy if exists "academia_entregaveis_config_write" on academia.entregaveis_config;
create policy "academia_entregaveis_config_write"
  on academia.entregaveis_config
  for all
  using ((select academia.is_admin()))
  with check ((select academia.is_admin()));

grant select, insert, update, delete on academia.entregaveis_config to authenticated;

create or replace function academia.tg_entregaveis_config_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists entregaveis_config_touch on academia.entregaveis_config;
create trigger entregaveis_config_touch
  before update on academia.entregaveis_config
  for each row execute function academia.tg_entregaveis_config_touch();

insert into academia.entregaveis_config (entregavel_id, bloqueado)
values ('plano-de-acao', true), ('diagnostico-final', true)
on conflict (entregavel_id) do nothing;
