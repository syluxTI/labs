-- Add the 'salus' product to the public.product_name enum.
-- Kept in its own migration (and therefore its own transaction) because a new
-- enum value cannot be USED in the same transaction it is added. Later salus
-- migrations (schema/objects/entitlements) reference 'salus'::product_name, so
-- this value must be committed first.
ALTER TYPE "public"."product_name" ADD VALUE IF NOT EXISTS 'salus';
