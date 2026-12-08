-- Lesson completion tracking
create table if not exists trilha_aula_completions (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references trilha_aulas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique (aula_id, user_id)
);

alter table trilha_aula_completions enable row level security;

create policy "Users can view own completions"
  on trilha_aula_completions for select
  using (auth.uid() = user_id);

create policy "Users can insert own completions"
  on trilha_aula_completions for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own completions"
  on trilha_aula_completions for delete
  using (auth.uid() = user_id);

-- Lesson 5-star ratings
create table if not exists trilha_aula_ratings (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references trilha_aulas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating >= 1 and rating <= 5),
  created_at timestamptz not null default now(),
  unique (aula_id, user_id)
);

alter table trilha_aula_ratings enable row level security;

create policy "Users can view own ratings"
  on trilha_aula_ratings for select
  using (auth.uid() = user_id);

create policy "Users can upsert own ratings"
  on trilha_aula_ratings for insert
  with check (auth.uid() = user_id);

create policy "Users can update own ratings"
  on trilha_aula_ratings for update
  using (auth.uid() = user_id);
