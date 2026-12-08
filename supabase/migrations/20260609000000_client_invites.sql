-- client_invites: histórico de convites de cadastro que o CS dispara pra
-- clientes FUTUROS direto da aba /vanguard/cadastros.
--
-- Não cria conta nem libera produto: só registra a INTENÇÃO (quais produtos
-- o cliente vai ter) + manda um email com link de cadastro. A liberação real
-- continua sendo feita depois nas abas existentes.
--
-- `opened_at` é preenchido pela edge function cs-invite-open quando o cliente
-- clica no link do email (rastreio de abertura). null = ainda não abriu.

create table public.client_invites (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique,
  -- FK na tabela real (shared.profiles); public.profiles é só a view. Mantém
  -- o nome default client_invites_sent_by_fkey pro embed do PostgREST.
  sent_by       uuid not null references shared.profiles(id),   -- CS que enviou
  client_email  text not null,
  client_name   text,
  products      public.product_name[] not null default '{}',    -- intenção (o que vai ter)
  sent_at       timestamptz not null default now(),
  opened_at     timestamptz,                                    -- null = ainda não abriu o convite
  created_at    timestamptz not null default now()
);

alter table public.client_invites enable row level security;

-- Staff interno (admin/director/cs/consultant) lê tudo. Read-only no front;
-- insert/update são feitos pelas edge functions com service role (bypassa RLS).
create policy "client_invites: staff read"
  on public.client_invites for select
  using ( public.is_internal_staff(auth.uid()) );

create index client_invites_sent_at_idx on public.client_invites (sent_at desc);
