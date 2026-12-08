-- BRL-207 — normaliza shared.profiles.phone para E.164 (+55DDDNUMERO).
--
-- Contexto: o campo acumulou 3 formatos misturados (verificado em prod
-- blrufsaciiefiujeeifn, 2026-07-17): "bonito" (61) 98385-9034 (481 linhas),
-- E.164 +5511932938311 (124) e dígitos crus. Origem: os forms gravavam o input
-- do usuário sem normalizar. O canon de storage é E.164 (ver src/lib/br-phone.ts):
-- é o que os CTAs wa.me, o match e o envio via uazapi esperam. Este passo
-- alinha os dados legados; os forms passam a gravar E.164 no mesmo PR.
--
-- Regra (espelha brPhoneToE164 de br-phone.ts):
--   national = dígitos; se tiver 12/13 dígitos começando com 55 (código do
--              país), remove o 55 -> sobra DDD + número.
--   phone    = '+55' || national  quando length(national) ∈ {10,11}
--              (DDD + 8/9 dígitos); caso contrário NULL.
-- O gate de comprimento descarta os 5 lixos existentes (2 e-mails no campo,
-- '123123123123' x2, um de 21 dígitos) sem precisar de regra específica.
-- Idempotente: um valor já em +55... (13 díg, começa 55) volta ao mesmo valor.
-- Números com DDD 55 (RS) têm 11 dígitos, não 12/13, então o 55 NÃO é removido.

create schema if not exists quarantine;

-- Snapshot reversível de TODO phone não-vazio antes de mutar (padrão da casa:
-- ~30 dias sem erro em prod -> drop). Permite reverter qualquer linha.
create table if not exists quarantine._shared_profiles_phone_brl207_20260717 as
  select id, phone as phone_original
  from shared.profiles
  where phone is not null and phone <> '';

comment on table quarantine._shared_profiles_phone_brl207_20260717 is
  'BRL-207: snapshot de shared.profiles.phone antes da normalização para E.164 em 2026-07-17 (id -> valor original). Política: ~30 dias sem erro em prod -> drop definitivo.';

with calc as (
  select
    id,
    phone,
    case
      when length(regexp_replace(phone, '[^0-9]', '', 'g')) in (12, 13)
       and left(regexp_replace(phone, '[^0-9]', '', 'g'), 2) = '55'
      then substr(regexp_replace(phone, '[^0-9]', '', 'g'), 3)
      else regexp_replace(phone, '[^0-9]', '', 'g')
    end as national
  from shared.profiles
  where phone is not null and phone <> ''
)
update shared.profiles p
set phone = case
      when length(c.national) in (10, 11) then '+55' || c.national
      else null
    end
from calc c
where p.id = c.id
  and p.phone is distinct from (
    case when length(c.national) in (10, 11) then '+55' || c.national else null end
  );
