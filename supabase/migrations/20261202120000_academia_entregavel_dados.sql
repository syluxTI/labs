create table if not exists academia.entregavel_dados (
  matricula_id  uuid not null references academia.matriculas(id) on delete cascade,
  entregavel_id text not null,
  dados         jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references auth.users(id) on delete set null,
  primary key (matricula_id, entregavel_id),
  constraint entregavel_dados_tamanho check (octet_length(dados::text) < 2000000)
);

comment on table academia.entregavel_dados is
  'Preenchimento do aluno em cada entregavel da Academia. Uma linha por (matricula, entregavel); `dados` guarda o mapa de chaves que a pagina do entregavel grava pela ponte (ver public/academia/entregaveis/ponte.js).';
comment on column academia.entregavel_dados.dados is
  'Mapa chave -> {t: "j"|"s", v: valor}. "j" = valor JSON ja decodificado (consultavel por operadores jsonb); "s" = string crua.';

create index if not exists idx_academia_entregavel_dados_entregavel
  on academia.entregavel_dados (entregavel_id, updated_at desc);

alter table academia.entregavel_dados enable row level security;

drop policy if exists academia_entregavel_dados_read on academia.entregavel_dados;
create policy academia_entregavel_dados_read on academia.entregavel_dados
  for select to authenticated
  using (matricula_id = (select academia.my_matricula_id()) or (select academia.is_staff()));

drop policy if exists academia_entregavel_dados_insert on academia.entregavel_dados;
create policy academia_entregavel_dados_insert on academia.entregavel_dados
  for insert to authenticated
  with check (matricula_id = (select academia.my_matricula_id()));

drop policy if exists academia_entregavel_dados_update on academia.entregavel_dados;
create policy academia_entregavel_dados_update on academia.entregavel_dados
  for update to authenticated
  using (matricula_id = (select academia.my_matricula_id()))
  with check (matricula_id = (select academia.my_matricula_id()));

drop policy if exists academia_entregavel_dados_delete on academia.entregavel_dados;
create policy academia_entregavel_dados_delete on academia.entregavel_dados
  for delete to authenticated
  using (matricula_id = (select academia.my_matricula_id()));

grant select, insert, update, delete on academia.entregavel_dados to authenticated;

drop trigger if exists trg_academia_entregavel_dados_touch on academia.entregavel_dados;
create trigger trg_academia_entregavel_dados_touch
  before update on academia.entregavel_dados
  for each row execute function academia.touch_updated_at();

create or replace function academia.entregavel_dados_todos(p_entregavel_id text)
 returns table(
   matricula_id uuid,
   aluno        text,
   empresa      text,
   dados        jsonb,
   updated_at   timestamptz
 )
 language plpgsql
 stable security definer
 set search_path to 'academia', 'public', 'shared', 'pg_temp'
as $$
begin
  if not academia.is_staff() then
    raise exception 'Apenas a equipe pode listar o preenchimento de todos os alunos';
  end if;

  return query
    select d.matricula_id,
           coalesce(p.full_name, '')::text,
           coalesce(c.name, '')::text,
           d.dados,
           d.updated_at
      from academia.entregavel_dados d
      join academia.matriculas m on m.id = d.matricula_id
      left join shared.profiles p on p.id = m.user_id
      left join shared.companies c on c.id = m.company_id
     where d.entregavel_id = p_entregavel_id
     order by d.updated_at desc;
end;
$$;

grant execute on function academia.entregavel_dados_todos(text) to authenticated;

comment on function academia.entregavel_dados_todos(text) is
  'Painel do consultor: preenchimento de todos os alunos num entregavel. Gate de staff dentro da funcao (SECURITY DEFINER).';

delete from academia.entregaveis_config where entregavel_id = 'plano-de-acao';
