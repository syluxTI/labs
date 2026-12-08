-- BRL-223 passo 3 (parte de dados) — resolução dos conflitos maestro.profiles × shared.profiles
--
-- Decisões registradas em:
--   work-logs/julho/26-07-10/2026-07-10-brl-223-lista-conflitos-maestro-profiles.md (editado em 10/07)
--
-- Das 72 divergências levantadas, em 71 a decisão foi "prevalece o shared.profiles"
-- (categorias: pessoa diferente exceto clendes+old, conta genérica, conta teste,
-- dado sujo no maestro, typos, maestro mais completo, shared mais completo, benignos)
-- → NENHUMA escrita necessária; display_name do maestro é simplesmente descartado.
--
-- Escritas efetivas desta migração:
--   Higiene: trim de trailing space no full_name de 3 linhas apontadas na lista.
--
-- clendes2002+old@yahoo.com.br (Amanda): a linha do shared foi removida manualmente
-- em 10/07 e FICA removida — decisão posterior do mesmo dia: só usuários maestro com
-- plano 'pro' entram em shared.profiles (ver 20260710150000), e essa conta é
-- 'business'. O nome da Amanda permanece em maestro.business_profiles.
--
-- Fora desta migração:
--   O reapontamento de código foi feito em 10/07 (remoção dos upserts de
--   display_name em maestro-admin-grant e maestro-enroll — únicos writers;
--   EventUsuariosPage/UsuariosAdminPage já liam shared via view public.profiles,
--   e o RPC grant_product_access só semeia business_profiles, assunto da Fase 2b).
--   A quarentena/drop de maestro.profiles vem em migração própria, depois que as
--   functions reapontadas estiverem deployadas.
--
-- Idempotente e inócua em stacks locais sem esses usuários (todos os comandos viram no-op).

-- Trailing spaces no full_name (higiene aprovada na lista de conflitos).
UPDATE shared.profiles
SET full_name = btrim(full_name),
    updated_at = now()
WHERE email IN (
  'amandadias.psicopp@gmail.com',   -- "Amanda Tayne Lima Dias "
  'marcosvanguard2026@gmail.com',   -- "Marcos Kodama "
  'rocha.trabalho@gmail.com'        -- "Deuselles Rocha "
)
AND full_name <> btrim(full_name);
