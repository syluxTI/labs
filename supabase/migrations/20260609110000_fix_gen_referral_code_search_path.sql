-- Fix: match.gen_referral_code() quebrava com "function gen_random_bytes(integer)
-- does not exist" sempre que um match.profiles era inserido sem referral_code.
--
-- Causa: o trigger set_referral_code roda com search_path fixo em (match,
-- pg_temp) e gen_referral_code chamava gen_random_bytes() sem qualificar o
-- schema — pgcrypto vive em `extensions`, que não está nesse path.
-- Qualificar a chamada resolve em qualquer contexto de search_path.

CREATE OR REPLACE FUNCTION match.gen_referral_code()
RETURNS text
LANGUAGE sql
SET search_path = ''
AS $$
  SELECT upper(translate(substr(encode(extensions.gen_random_bytes(8), 'base64'), 1, 8), '/+=il0O', 'XYZABCDE'));
$$;
