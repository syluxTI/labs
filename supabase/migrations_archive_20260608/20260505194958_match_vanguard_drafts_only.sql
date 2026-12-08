-- Match Vanguard: garantir que todos os perfis comecem como rascunho.
--
-- O backfill original (20260430130000) auto-publicava perfis que já tinham
-- services_description + contato primário. O CS pediu pra começar tudo como
-- rascunho: ele revisa empresa por empresa e publica manualmente.

UPDATE public.match_vanguard_profiles
   SET is_published = false,
       unpublished_at = COALESCE(unpublished_at, now())
 WHERE is_published = true;
