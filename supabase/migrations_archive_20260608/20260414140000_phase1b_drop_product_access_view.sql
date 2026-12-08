-- Phase 1b step 2: drop the public.product_access compatibility view.
-- All frontend/edge call sites now use public.get_my_products() RPC (see
-- 20260414130000_phase1b_product_access_rpc.sql).
-- shared.product_access remains the source of truth.

DROP VIEW IF EXISTS public.product_access;
