-- BRL-335 (follow-up) — advisor "Security Definer View" em public.user_roles.
--
-- A view de compat criada na 20260720150000 não declarou security_invoker, e o
-- default do Postgres 15+ para views é security_invoker = off: ela executa com
-- as permissões do dono (postgres), então o RLS de shared.user_roles_v2 nunca
-- era avaliado — qualquer authenticated enxergava todas as roles de vanguard.
--
-- Com invoker = on a view passa a respeitar as policies da tabela base
-- (read own / read consultant rows / read cs rows / staff manage) e o GRANT
-- SELECT que `authenticated` já tem sobre shared.user_roles_v2.
--
-- Sem impacto de consumidor: a view não é lida por src/ nem pelas edge
-- functions (BRL-224 migrou tudo para shared.user_roles_v2 direto).

alter view public.user_roles set (security_invoker = on);

-- `anon` nunca teve grant em shared.user_roles_v2; sob invoker esse SELECT só
-- resultaria em permission denied. Remove o grant morto herdado da migration
-- anterior em vez de deixar um privilégio que não significa nada.
revoke select on public.user_roles from anon;

comment on view public.user_roles is
  'BRL-335: view de compat somente-leitura sobre shared.user_roles_v2 (product=vanguard), com security_invoker=on (respeita o RLS da tabela base). A tabela homônima foi arquivada em quarantine.user_roles_v1_shared. `id` é sintético (a v2 tem PK composta). Escritas devem ir direto em shared.user_roles_v2.';
