-- Co-gestão de workspace no Maestro (BRL-297 follow-up):
-- Um sócio (mesmo workspace via maestro.same_workspace — empresa em comum por
-- shared.profiles.company_id ou shared.company_products) tem as mesmas
-- permissões do dono sobre os PRODUTOS dos negócios compartilhados, e lê a
-- assinatura do dono para resolver plano/limites na UI.
--
-- Escrita de products por sócio: o INSERT chega sem user_id e os triggers
-- (tg_enforce_product_limit / sync a partir de businesses.user_id) atribuem o
-- DONO do business à linha — o WITH CHECK abaixo valida a linha resultante,
-- então o limite do plano continua contando contra o dono, nunca contra o
-- sócio. Leitura de products/businesses por workspace já existia (BRL-223).

-- Products: CRUD para membros do workspace do dono da linha.
drop policy if exists "Workspace members insert products" on maestro.products;
create policy "Workspace members insert products" on maestro.products
  for insert to authenticated
  with check (maestro.same_workspace(auth.uid(), user_id));

drop policy if exists "Workspace members update products" on maestro.products;
create policy "Workspace members update products" on maestro.products
  for update to authenticated
  using (maestro.same_workspace(auth.uid(), user_id))
  with check (maestro.same_workspace(auth.uid(), user_id));

drop policy if exists "Workspace members delete products" on maestro.products;
create policy "Workspace members delete products" on maestro.products
  for delete to authenticated
  using (maestro.same_workspace(auth.uid(), user_id));

-- Limite de produtos: o trigger precisa resolver o DONO DO BUSINESS antes do
-- NEW.user_id — a coluna tem DEFAULT auth.uid() e trg_enforce_product_limit
-- roda antes (ordem alfabética) de trg_products_sync_user_id, então um INSERT
-- de sócio chegava aqui com user_id = sócio e falhava com "no live
-- subscription". Para o dono os dois ids coincidem, por isso nunca doeu.
CREATE OR REPLACE FUNCTION maestro.tg_enforce_product_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maestro', 'public', 'pg_temp'
AS $function$
DECLARE
  v_plan_code TEXT;
  v_max       INT;
  v_count     INT;
  v_user_id   UUID;
BEGIN
  v_user_id := COALESCE(
    (SELECT user_id FROM maestro.businesses WHERE id = NEW.business_id),
    NEW.user_id,
    auth.uid()
  );
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for product insert'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  SELECT pl.code, pl.max_products
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = v_user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.products WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % produtos (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- Assinaturas: sócio lê a assinatura do dono (plano/limites na UI e cohort
-- "paid" do workspace). Somente leitura — gestão continua do dono/admin.
drop policy if exists "Workspace members read subscriptions" on maestro.subscriptions;
create policy "Workspace members read subscriptions" on maestro.subscriptions
  for select to authenticated
  using (maestro.same_workspace(auth.uid(), user_id));

drop policy if exists "Workspace members read paid subscriptions" on maestro.paid_subscriptions;
create policy "Workspace members read paid subscriptions" on maestro.paid_subscriptions
  for select to authenticated
  using (maestro.same_workspace(auth.uid(), user_id));
