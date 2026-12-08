-- BRL-207 (follow-up) — re-normaliza shared.profiles.phone para E.164 e instala
-- uma guarda permanente no banco.
--
-- Contexto: a 20260717160000 (BRL-207) normalizou o campo para E.164 e corrigiu
-- os writers CONHECIDOS na época. Mas a 20260720170000 (fase2c salus -> shared)
-- fez backfill de salus.business_profiles.phone — que nunca foi normalizada,
-- guardava o formato "bonito" (61) 98385-9034 — direto em shared.profiles.phone,
-- sem passar pelo canon. Isso reintroduziu 96 linhas fora do padrão; outras 2
-- vieram de edge functions de enroll/save que ainda gravavam o input cru.
-- Verificado em prod (blrufsaciiefiujeeifn) em 2026-07-23: 98 linhas no formato
-- (61) 98385-9034, todas escritas DEPOIS da migração da BRL-207.
--
-- A lição: normalizar só na origem conhecida não basta — uma migração de
-- backfill futura (ex.: um "fase2c do atlas") repetiria o bug. Este passo fecha
-- isso no banco:
--   1. shared.normalize_phone_e164(text): a regra de brPhoneToE164
--      (src/lib/br-phone.ts) / toE164BrPhone (_shared/br-phone.ts) em SQL.
--   2. Um BEFORE INSERT/UPDATE trigger em shared.profiles.phone: QUALQUER writer
--      (form, edge function OU migração) passa a gravar E.164 — à prova da
--      recorrência.
--   3. Re-normaliza os dados legados existentes (idempotente).
--
-- Snapshot reversível antes de mutar (padrão da casa: ~30 dias sem erro -> drop).

-- ---------------------------------------------------------------------------
-- 1. Função de normalização — espelha nationalDigits + toE164BrPhone
-- ---------------------------------------------------------------------------
-- Regra (idêntica ao helper TS, byte a byte, para o trigger e as edge functions
-- concordarem):
--   digits   = só os dígitos.
--   national = se digits tem 12/13 e começa com 55 (código do país), remove o 55.
--   national = national[:11]                (cap de 11 = DDD + 9 dígitos).
--   phone    = '+55' || national  quando length(national) >= 10; senão NULL.
create or replace function shared.normalize_phone_e164(raw text)
returns text
language plpgsql
immutable
as $$
declare
  d text;
begin
  if raw is null then
    return null;
  end if;
  d := regexp_replace(raw, '\D', '', 'g');
  -- Remove o 55 de país quando o valor já veio em E.164 (12/13 dígitos).
  -- Números com DDD 55 (RS) têm 11 dígitos, não 12/13, então NÃO são afetados.
  if length(d) in (12, 13) and left(d, 2) = '55' then
    d := substr(d, 3);
  end if;
  d := left(d, 11);
  if length(d) < 10 then
    return null;  -- lixo / campo vazio vira null em vez de dado sujo.
  end if;
  return '+55' || d;
end;
$$;

comment on function shared.normalize_phone_e164(text) is
  'BRL-207: normaliza um telefone BR (cru, mascarado ou já em E.164) para o canon +55DDDNUMERO. Espelha toE164BrPhone de supabase/functions/_shared/br-phone.ts e brPhoneToE164 de src/lib/br-phone.ts. Usada pelo trigger profiles_phone_e164.';

-- ---------------------------------------------------------------------------
-- 2. Trigger — normaliza toda escrita de shared.profiles.phone
-- ---------------------------------------------------------------------------
create or replace function shared.trg_profiles_phone_e164()
returns trigger
language plpgsql
as $$
begin
  new.phone := shared.normalize_phone_e164(new.phone);
  return new;
end;
$$;

drop trigger if exists profiles_phone_e164 on shared.profiles;
create trigger profiles_phone_e164
  before insert or update of phone on shared.profiles
  for each row
  execute function shared.trg_profiles_phone_e164();

-- ---------------------------------------------------------------------------
-- 3. Re-normaliza o legado
-- ---------------------------------------------------------------------------
create schema if not exists quarantine;

create table if not exists quarantine._shared_profiles_phone_brl207b_20260723 as
  select id, phone as phone_original
  from shared.profiles
  where phone is not null and phone <> '';

comment on table quarantine._shared_profiles_phone_brl207b_20260723 is
  'BRL-207 follow-up: snapshot de shared.profiles.phone antes da re-normalização para E.164 em 2026-07-23 (id -> valor original). Política: ~30 dias sem erro em prod -> drop definitivo.';

-- O trigger acima já normalizaria numa escrita; este UPDATE aplica ao legado.
-- Idempotente: o guard `is distinct from` pula as ~607 linhas já em E.164 e só
-- toca as que mudam (98 em prod na verificação de 2026-07-23).
update shared.profiles p
set phone = shared.normalize_phone_e164(p.phone)
where p.phone is not null
  and p.phone is distinct from shared.normalize_phone_e164(p.phone);
