-- Troca de email do login não propagava para public.company_contacts: a tela
-- de Liberar acesso (Hub) mostra o email do contato primário da empresa, que
-- continuava com o endereço antigo mesmo depois da troca em auth/profiles.
--
-- Estende o trigger de sincronização (BRL-202) para, além de
-- shared.profiles.email, atualizar os contatos da empresa do usuário cujo
-- email era exatamente o email de login antigo — mesmo endereço = mesma caixa,
-- então a troca vale para o contato também. Contatos com outro email (pessoa
-- diferente) não são tocados.

CREATE OR REPLACE FUNCTION "shared"."sync_profile_email_from_auth"()
RETURNS trigger
LANGUAGE "plpgsql" SECURITY DEFINER
SET "search_path" TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  UPDATE "shared"."profiles"
     SET "email" = NEW."email"
   WHERE "id" = NEW."id"
     AND "email" IS DISTINCT FROM NEW."email";

  UPDATE "public"."company_contacts" cc
     SET "email" = NEW."email",
         "updated_at" = now()
    FROM "shared"."profiles" p
   WHERE p."id" = NEW."id"
     AND p."company_id" IS NOT NULL
     AND cc."company_id" = p."company_id"
     AND lower(cc."email") = lower(OLD."email");

  RETURN NEW;
END;
$$;
