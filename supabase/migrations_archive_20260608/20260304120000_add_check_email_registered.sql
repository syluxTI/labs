-- RPC function to check if an email is registered (for password recovery UX)
create or replace function public.check_email_registered(input_email text)
returns boolean
language sql
security definer
stable
as $$
  select exists(
    select 1 from auth.users where email = lower(trim(input_email))
  );
$$;

grant execute on function public.check_email_registered(text) to anon, authenticated;
