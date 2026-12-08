do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'imov_dias'
     )
  then
    alter publication supabase_realtime add table public.imov_dias;
  end if;
end $$;;
